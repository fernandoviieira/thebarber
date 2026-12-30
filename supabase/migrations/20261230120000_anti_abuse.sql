-- Anti-abuso antes da distribuição do SaaS.
--
-- 1. customers_select_own liberava as linhas de customers cujo e-mail batia com o do JWT.
--    Com a confirmação de e-mail desligada, bastava cadastrar o e-mail de outra pessoa para
--    ler nome, telefone, nascimento e gasto dela em todas as barbearias. Nenhuma tela de
--    cliente usa essa leitura: só o painel admin lê customers.
-- 2. create_appointment_safe (cliente): valida nome e WhatsApp (o nome vai na mensagem do
--    WhatsApp; texto livre virava relay de spam), data até 60 dias, horário no expediente
--    da loja e do profissional e limite de agendamentos ativos por cliente.
-- 3. claim_whatsapp_notification: cada agendamento notifica no máximo uma vez por tipo, e
--    cada barbearia tem um teto de envios por hora. Uma instância só da Evolution atende
--    todas as barbearias: um abuso derrubaria o WhatsApp de todo mundo.

-- ---------------------------------------------------------------------
-- 1. Leitura de customers por e-mail
-- ---------------------------------------------------------------------
drop policy if exists customers_select_own on public.customers;

-- ---------------------------------------------------------------------
-- 2. Agendamento pelo cliente
-- ---------------------------------------------------------------------
create or replace function public.create_appointment_safe(
  p_customer_name text, p_customer_phone text, p_service text, p_barber text, p_barber_id uuid,
  p_date date, p_time text, p_price numeric, p_original_price numeric, p_status text,
  p_barbershop_id uuid, p_user_id uuid default null, p_duration integer default null,
  p_created_by_admin boolean default false, p_tip_amount numeric default 0,
  p_payment_method text default null, p_venda_id uuid default null
)
returns json
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  c_max_days      constant integer := 60;  -- agenda aberta até hoje + 60 dias
  c_max_per_shop  constant integer := 3;   -- agendamentos ativos por cliente na mesma loja
  c_max_total     constant integer := 6;   -- agendamentos ativos por cliente em todas as lojas

  v_uid       uuid := auth.uid();
  v_is_admin  boolean;
  v_now       timestamp := now() at time zone 'America/Sao_Paulo';
  v_today     date := (now() at time zone 'America/Sao_Paulo')::date;
  v_name      text;
  v_phone     text := p_customer_phone;
  v_digits    integer;
  v_status    text    := p_status;
  v_user      uuid    := p_user_id;
  v_price     numeric := p_price;
  v_original  numeric := p_original_price;
  v_duration  integer := coalesce(p_duration, 30);
  v_payment   text    := p_payment_method;
  v_tip       numeric := p_tip_amount;
  v_venda     uuid    := p_venda_id;
  v_by_admin  boolean := p_created_by_admin;
  v_names     text[];
  v_matched   integer;
  v_sum       numeric;
  v_dur_sum   integer;
  v_sub_id    uuid;
  v_limit     integer;
  v_used      integer;
  v_start     integer;
  v_end       integer;
  v_count     integer;
  v_new_id    uuid;
  v_settings  record;
  v_work_days jsonb;
  v_day       jsonb;
begin
  if v_uid is null then
    return json_build_object('success', false, 'error', 'Faça login para agendar.');
  end if;

  if p_time is null or p_time !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then
    return json_build_object('success', false, 'error', 'Horário inválido.');
  end if;
  v_start := split_part(p_time, ':', 1)::integer * 60 + split_part(p_time, ':', 2)::integer;

  select work_days::jsonb into v_work_days
    from barbers where id = p_barber_id and barbershop_id = p_barbershop_id;
  if not found then
    return json_build_object('success', false, 'error', 'Profissional inválido.');
  end if;

  -- Nome sem quebras de linha nem caracteres de controle (ele vai na mensagem do WhatsApp)
  v_name := btrim(regexp_replace(coalesce(p_customer_name, ''), '[[:cntrl:][:space:]]+', ' ', 'g'));

  v_is_admin := public.is_shop_admin(p_barbershop_id);

  if v_is_admin then
    v_name := coalesce(nullif(left(v_name, 80), ''), 'Cliente');
  else
    if length(v_name) < 2 or length(v_name) > 60
       or v_name ~* '(https?://|www\.|\.(com|net|org|br|ly|io|me|xyz|info|site|online|link|app|shop)(/|$|[^a-z]))' then
      return json_build_object('success', false, 'error', 'Informe um nome válido.');
    end if;

    v_phone  := btrim(coalesce(p_customer_phone, ''));
    v_digits := length(regexp_replace(v_phone, '\D', '', 'g'));
    if v_phone !~ '^[0-9 ()+.-]{10,20}$' or v_digits < 10 or v_digits > 13 then
      return json_build_object('success', false, 'error', 'Informe um WhatsApp válido.');
    end if;

    if p_date is null or p_date < v_today or p_date > v_today + c_max_days then
      return json_build_object('success', false, 'error', 'Data inválida.');
    end if;
    if p_date = v_today and v_start <= extract(hour from v_now)::integer * 60 + extract(minute from v_now)::integer then
      return json_build_object('success', false, 'error', 'Este horário já passou.');
    end if;

    -- Preço e duração vêm do cadastro de serviços ("Corte, Barba" -> 2 serviços)
    v_names := array(
      select distinct btrim(x) from unnest(string_to_array(p_service, ',')) x where btrim(x) <> ''
    );
    select count(*), coalesce(sum(price), 0), coalesce(sum(dur), 0)
      into v_matched, v_sum, v_dur_sum
      from (
        select name, min(price) as price,
               min(coalesce(nullif(regexp_replace(duration, '\D', '', 'g'), '')::integer, 0)) as dur
        from services
        where barbershop_id = p_barbershop_id and name = any(v_names)
        group by name
      ) t;

    if v_matched <> coalesce(cardinality(v_names), 0) or v_matched = 0 then
      -- Fallback: nome de serviço que contém vírgula
      select count(*), coalesce(sum(price), 0), coalesce(sum(dur), 0)
        into v_matched, v_sum, v_dur_sum
        from (
          select name, min(price) as price,
                 min(coalesce(nullif(regexp_replace(duration, '\D', '', 'g'), '')::integer, 0)) as dur
          from services
          where barbershop_id = p_barbershop_id and name = btrim(p_service)
          group by name
        ) t;
      if v_matched <> 1 then
        return json_build_object('success', false, 'error', 'Serviço inválido.');
      end if;
    end if;

    v_status   := 'pendente';
    v_user     := v_uid;
    v_by_admin := false;
    v_tip      := 0;
    v_venda    := null;
    v_original := v_sum;
    v_price    := v_sum;
    v_duration := case when v_dur_sum > 0 then v_dur_sum else 30 end;
    v_payment  := null;

    -- Expediente: a mesma regra da tela de horários (loja e profissional, com a duração)
    select is_closed, opening_time, closing_time into v_settings
      from barbershop_settings where barbershop_id = p_barbershop_id;
    if found then
      if coalesce(v_settings.is_closed, false) then
        return json_build_object('success', false, 'error', 'A barbearia não está recebendo agendamentos.');
      end if;
      if v_settings.opening_time ~ '^[0-9]{1,2}:[0-9]{2}' and v_settings.closing_time ~ '^[0-9]{1,2}:[0-9]{2}'
         and (v_start < split_part(v_settings.opening_time, ':', 1)::integer * 60 + split_part(v_settings.opening_time, ':', 2)::integer
              or v_start + v_duration > split_part(v_settings.closing_time, ':', 1)::integer * 60 + split_part(v_settings.closing_time, ':', 2)::integer) then
        return json_build_object('success', false, 'error', 'Horário fora do funcionamento da barbearia.');
      end if;
    end if;

    if v_work_days is not null and jsonb_typeof(v_work_days) = 'object' then
      v_day := v_work_days -> extract(dow from p_date)::integer::text;
      if v_day is null or coalesce((v_day ->> 'active')::boolean, false) is not true then
        return json_build_object('success', false, 'error', 'O profissional não atende neste dia.');
      end if;
      if coalesce(v_day ->> 'start', '') ~ '^[0-9]{1,2}:[0-9]{2}' and coalesce(v_day ->> 'end', '') ~ '^[0-9]{1,2}:[0-9]{2}'
         and (v_start < split_part(v_day ->> 'start', ':', 1)::integer * 60 + split_part(v_day ->> 'start', ':', 2)::integer
              or v_start + v_duration > split_part(v_day ->> 'end', ':', 1)::integer * 60 + split_part(v_day ->> 'end', ':', 2)::integer) then
        return json_build_object('success', false, 'error', 'Horário fora do expediente do profissional.');
      end if;
    end if;

    if p_payment_method = 'plano' then
      select s.id, coalesce(pl.limit_services, 0)
        into v_sub_id, v_limit
        from club_subscriptions s
        join club_plans pl on pl.id = s.plan_id
       where s.customer_id = v_uid
         and s.barbershop_id = p_barbershop_id
         and s.status = 'active'
       order by s.created_at desc
       limit 1
       for update of s;

      if v_sub_id is null then
        return json_build_object('success', false, 'error', 'Você não possui um plano ativo nesta barbearia.');
      end if;

      select count(*) into v_used from club_usage_history where subscription_id = v_sub_id;
      if v_used >= v_limit then
        return json_build_object('success', false, 'error', 'Seu plano não possui mais créditos disponíveis. Agende sem o plano.');
      end if;

      v_price   := 0;
      v_payment := 'plano';
    end if;
  end if;

  -- Serializa reservas do mesmo barbeiro/dia (evita agendamento em dobro)
  perform pg_advisory_xact_lock(hashtext(p_barber_id::text || p_date::text));

  v_end := v_start + v_duration;

  select count(*) into v_count
    from appointments
   where barber_id = p_barber_id
     and date = p_date
     and status in ('pendente', 'confirmado')
     and v_start < ((split_part(time, ':', 1)::integer * 60) + split_part(time, ':', 2)::integer + coalesce(duration, 30))
     and v_end   > ((split_part(time, ':', 1)::integer * 60) + split_part(time, ':', 2)::integer);

  if v_count > 0 then
    return json_build_object('success', false, 'error', 'Este horário entra em conflito com outro agendamento já existente.');
  end if;

  -- Limite de agendamentos ativos: uma conta não consegue lotar a agenda de uma loja
  if not v_is_admin then
    perform pg_advisory_xact_lock(hashtext('appointments_user:' || v_uid::text));

    select count(*) filter (where barbershop_id = p_barbershop_id), count(*)
      into v_count, v_used
      from appointments
     where user_id = v_uid
       and status in ('pendente', 'confirmado')
       and date >= v_today;

    if v_count >= c_max_per_shop then
      return json_build_object('success', false, 'error',
        format('Você já tem %s agendamentos em aberto nesta barbearia. Cancele um para marcar outro.', c_max_per_shop));
    end if;
    if v_used >= c_max_total then
      return json_build_object('success', false, 'error', 'Você já tem muitos agendamentos em aberto.');
    end if;
  end if;

  insert into appointments (
    customer_name, customer_phone, service, barber, barber_id,
    date, time, price, original_price, status, barbershop_id,
    user_id, duration, created_by_admin, tip_amount, payment_method, venda_id
  ) values (
    v_name, v_phone, p_service, p_barber, p_barber_id,
    p_date, p_time, v_price, v_original, v_status, p_barbershop_id,
    v_user, v_duration, v_by_admin, v_tip, v_payment, v_venda
  )
  returning id into v_new_id;

  if v_sub_id is not null then
    insert into club_usage_history (subscription_id, appointment_id, used_at)
    values (v_sub_id, v_new_id, now());
  end if;

  -- 'appointment_id' é o nome que o frontend lê; 'id' mantido por compatibilidade
  return json_build_object('success', true, 'id', v_new_id, 'appointment_id', v_new_id);
end;
$function$;

-- ---------------------------------------------------------------------
-- 3. Notificação de WhatsApp: uma por tipo e teto por barbearia
-- ---------------------------------------------------------------------
alter table public.appointments
  add column if not exists notified_created_at   timestamptz,
  add column if not exists notified_cancelled_at timestamptz;

-- Chamada só pela edge function send-whatsapp (service_role). Devolve:
--   'ok'            pode enviar (já marcado como enviado)
--   'already_sent'  este agendamento já recebeu este aviso
--   'rate_limited'  a barbearia passou do teto de avisos por hora
--   'not_found'     agendamento inexistente
create or replace function public.claim_whatsapp_notification(p_appointment_id uuid, p_type text)
returns text
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  c_max_per_hour constant integer := 40;
  v_shop  uuid;
  v_sent  timestamptz;
  v_count integer;
begin
  if p_type not in ('created', 'cancelled') then
    raise exception 'tipo de aviso inválido: %', p_type using errcode = '22023';
  end if;

  select barbershop_id, case when p_type = 'created' then notified_created_at else notified_cancelled_at end
    into v_shop, v_sent
    from appointments where id = p_appointment_id
    for update;
  if not found then return 'not_found'; end if;
  if v_sent is not null then return 'already_sent'; end if;

  perform pg_advisory_xact_lock(hashtext('whatsapp_shop:' || coalesce(v_shop::text, '')));

  select count(*) into v_count
    from appointments
   where barbershop_id is not distinct from v_shop
     and (notified_created_at > now() - interval '1 hour' or notified_cancelled_at > now() - interval '1 hour');
  if v_count >= c_max_per_hour then return 'rate_limited'; end if;

  if p_type = 'created' then
    update appointments set notified_created_at = now() where id = p_appointment_id;
  else
    update appointments set notified_cancelled_at = now() where id = p_appointment_id;
  end if;
  return 'ok';
end;
$function$;

revoke all on function public.claim_whatsapp_notification(uuid, text) from public, anon, authenticated;
grant execute on function public.claim_whatsapp_notification(uuid, text) to service_role;
