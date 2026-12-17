-- =====================================================================
-- Endurecimento de RLS (item 2 da revisão de segurança)
--
-- Antes: permissões baseadas em profiles.role / profiles.barbershop_id,
-- que o próprio usuário podia alterar; check_admin() sem escopo de
-- barbearia; várias tabelas com USING (true).
--
-- Agora: "admin de uma barbearia" = dono (barbershops.owner_id) ou
-- membro de barbershop_admins (gerenciado só pelo SQL editor/service role).
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- 1. Admins adicionais (além do dono). Sem escrita pelo client.
-- ---------------------------------------------------------------------
create table if not exists public.barbershop_admins (
  barbershop_id uuid not null references public.barbershops(id) on delete cascade,
  user_id       uuid not null references auth.users(id) on delete cascade,
  created_at    timestamptz not null default now(),
  primary key (barbershop_id, user_id)
);
alter table public.barbershop_admins enable row level security;
revoke insert, update, delete on public.barbershop_admins from anon, authenticated;

-- ---------------------------------------------------------------------
-- 2. Helpers de autorização
-- ---------------------------------------------------------------------
create or replace function public.is_admin_of(p_user uuid, p_barbershop uuid)
returns boolean
language sql stable security definer
set search_path = public
as $$
  select p_user is not null and p_barbershop is not null and (
    exists (select 1 from barbershops b where b.id = p_barbershop and b.owner_id = p_user)
    or exists (select 1 from barbershop_admins a where a.barbershop_id = p_barbershop and a.user_id = p_user)
  );
$$;

create or replace function public.is_shop_admin(p_barbershop uuid)
returns boolean
language sql stable security definer
set search_path = public
as $$
  select public.is_admin_of(auth.uid(), p_barbershop);
$$;

revoke execute on function public.is_admin_of(uuid, uuid) from public, anon, authenticated;
grant execute on function public.is_shop_admin(uuid) to anon, authenticated;

-- Requisição vinda do app (anon/authenticated)? service_role e SQL editor não são restringidos.
create or replace function public.is_client_request()
returns boolean
language sql stable
as $$
  select coalesce(auth.role(), '') in ('authenticated', 'anon');
$$;

-- ---------------------------------------------------------------------
-- 3. Remove TODAS as policies atuais das tabelas abaixo
--    (policies permissivas somam com OR: qualquer sobra reabriria a tabela)
-- ---------------------------------------------------------------------
do $$
declare r record;
begin
  for r in
    select policyname, tablename from pg_policies
    where schemaname = 'public'
      and tablename in (
        'profiles', 'barbershops', 'barbershop_admins', 'appointments',
        'barbers', 'services', 'barbershop_settings',
        'inventory', 'expenses', 'customers', 'customer_packages',
        'cash_flow', 'cash_transactions', 'barber_advances',
        'club_plans', 'club_subscriptions', 'club_usage_history'
      )
  loop
    execute format('drop policy %I on public.%I', r.policyname, r.tablename);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- 4. profiles
-- ---------------------------------------------------------------------
-- Cadastro: não confia no metadata enviado pelo navegador
create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer
set search_path = public
as $$
declare
  v_role text := case when new.raw_user_meta_data->>'role' = 'admin' then 'admin' else 'client' end;
  v_shop uuid;
begin
  begin
    v_shop := nullif(new.raw_user_meta_data->>'barbershop_id', '')::uuid;
  exception when others then
    v_shop := null;
  end;

  -- Admin recém-cadastrado ainda não tem barbearia (cria em /registrar)
  if v_role = 'admin' then v_shop := null; end if;
  if v_shop is not null and not exists (select 1 from barbershops where id = v_shop) then
    v_shop := null;
  end if;

  insert into public.profiles (id, full_name, role, barbershop_id)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', 'Usuário Novo'),
    v_role,
    v_shop
  );
  return new;
end;
$$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;

-- Invariante: role 'admin' com barbearia só para quem administra essa barbearia
create or replace function public.profiles_guard()
returns trigger
language plpgsql security definer
set search_path = public
as $$
begin
  if not public.is_client_request() then return new; end if;

  if tg_op = 'UPDATE' and new.id is distinct from old.id then
    raise exception 'Não é permitido alterar o id do perfil' using errcode = '42501';
  end if;

  if new.role is null or new.role not in ('admin', 'client') then
    raise exception 'role inválido' using errcode = '42501';
  end if;

  if new.role = 'admin'
     and new.barbershop_id is not null
     and (tg_op = 'INSERT'
          or new.role is distinct from old.role
          or new.barbershop_id is distinct from old.barbershop_id)
     and not public.is_admin_of(new.id, new.barbershop_id) then
    raise exception 'Somente o dono pode ser admin desta barbearia' using errcode = '42501';
  end if;

  return new;
end;
$$;

drop trigger if exists profiles_guard on public.profiles;
create trigger profiles_guard
  before insert or update on public.profiles
  for each row execute function public.profiles_guard();

create policy profiles_select on public.profiles
  for select to authenticated
  using (
    id = (select auth.uid())
    or public.is_shop_admin(barbershop_id)
    or exists (
      select 1 from public.club_subscriptions s
      where s.customer_id = profiles.id and public.is_shop_admin(s.barbershop_id)
    )
  );

create policy profiles_insert_self on public.profiles
  for insert to authenticated
  with check (id = (select auth.uid()));

create policy profiles_update_self on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- ---------------------------------------------------------------------
-- 5. barbershops
-- ---------------------------------------------------------------------
-- Campos de cobrança só mudam pelo webhook (service_role); trial definido pelo banco
create or replace function public.barbershops_billing_guard()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if not public.is_client_request() then return new; end if;

  if tg_op = 'INSERT' then
    new.subscription_status := 'trialing';
    new.trial_ends_at       := now() + interval '20 days';
    new.expires_at          := new.trial_ends_at;
    new.current_plan        := null;
    new.subscription_id     := null;
    new.stripe_customer_id  := null;
  else
    new.owner_id            := old.owner_id;
    new.subscription_status := old.subscription_status;
    new.trial_ends_at       := old.trial_ends_at;
    new.expires_at          := old.expires_at;
    new.current_plan        := old.current_plan;
    new.subscription_id     := old.subscription_id;
    new.stripe_customer_id  := old.stripe_customer_id;
  end if;
  return new;
end;
$$;

drop trigger if exists barbershops_billing_guard on public.barbershops;
create trigger barbershops_billing_guard
  before insert or update on public.barbershops
  for each row execute function public.barbershops_billing_guard();

-- IDs do Stripe deixam de ser públicos (o frontend nunca os lê)
revoke select on public.barbershops from anon, authenticated;
grant select (id, name, slug, owner_id, address, phone,
              subscription_status, current_plan, trial_ends_at, expires_at)
  on public.barbershops to anon, authenticated;

create policy barbershops_select_public on public.barbershops
  for select to anon, authenticated using (true);

create policy barbershops_insert_owner on public.barbershops
  for insert to authenticated
  with check (owner_id = (select auth.uid()));

create policy barbershops_update_admin on public.barbershops
  for update to authenticated
  using (public.is_shop_admin(id))
  with check (public.is_shop_admin(id));

create policy barbershops_delete_owner on public.barbershops
  for delete to authenticated
  using (owner_id = (select auth.uid()));

create policy barbershop_admins_select_own on public.barbershop_admins
  for select to authenticated
  using (user_id = (select auth.uid()) or public.is_shop_admin(barbershop_id));

-- ---------------------------------------------------------------------
-- 6. Catálogo público (vitrine): leitura aberta, escrita só do admin
-- ---------------------------------------------------------------------
create policy barbers_select_public on public.barbers
  for select to anon, authenticated using (true);
create policy barbers_admin_all on public.barbers
  for all to authenticated
  using (public.is_shop_admin(barbershop_id)) with check (public.is_shop_admin(barbershop_id));

create policy services_select_public on public.services
  for select to anon, authenticated using (true);
create policy services_admin_all on public.services
  for all to authenticated
  using (public.is_shop_admin(barbershop_id)) with check (public.is_shop_admin(barbershop_id));

create policy settings_select_public on public.barbershop_settings
  for select to anon, authenticated using (true);
create policy settings_admin_all on public.barbershop_settings
  for all to authenticated
  using (public.is_shop_admin(barbershop_id)) with check (public.is_shop_admin(barbershop_id));

-- ---------------------------------------------------------------------
-- 7. Dados internos da barbearia: só admin
-- ---------------------------------------------------------------------
create policy inventory_admin_all on public.inventory
  for all to authenticated
  using (public.is_shop_admin(barbershop_id)) with check (public.is_shop_admin(barbershop_id));

create policy expenses_admin_all on public.expenses
  for all to authenticated
  using (public.is_shop_admin(barbershop_id)) with check (public.is_shop_admin(barbershop_id));

create policy customer_packages_admin_all on public.customer_packages
  for all to authenticated
  using (public.is_shop_admin(barbershop_id)) with check (public.is_shop_admin(barbershop_id));

create policy cash_flow_admin_all on public.cash_flow
  for all to authenticated
  using (public.is_shop_admin(barbershop_id)) with check (public.is_shop_admin(barbershop_id));

create policy cash_transactions_admin_all on public.cash_transactions
  for all to authenticated
  using (public.is_shop_admin(barbershop_id)) with check (public.is_shop_admin(barbershop_id));

create policy barber_advances_admin_all on public.barber_advances
  for all to authenticated
  using (public.is_shop_admin(barbershop_id)) with check (public.is_shop_admin(barbershop_id));

create policy customers_admin_all on public.customers
  for all to authenticated
  using (public.is_shop_admin(barbershop_id)) with check (public.is_shop_admin(barbershop_id));
create policy customers_select_own on public.customers
  for select to authenticated
  using (email = (select auth.jwt() ->> 'email'));

-- ---------------------------------------------------------------------
-- 8. Clube de assinatura
-- ---------------------------------------------------------------------
create policy club_plans_select on public.club_plans
  for select to anon, authenticated
  using (
    is_active = true
    or public.is_shop_admin(barbershop_id)
    or exists (select 1 from public.club_subscriptions s
               where s.plan_id = club_plans.id and s.customer_id = (select auth.uid()))
  );
create policy club_plans_admin_all on public.club_plans
  for all to authenticated
  using (public.is_shop_admin(barbershop_id)) with check (public.is_shop_admin(barbershop_id));

-- Escrita normal vem do stripe-webhook (service_role); admin pode ajustar a própria loja
create policy club_subscriptions_select on public.club_subscriptions
  for select to authenticated
  using (customer_id = (select auth.uid()) or public.is_shop_admin(barbershop_id));
create policy club_subscriptions_admin_all on public.club_subscriptions
  for all to authenticated
  using (public.is_shop_admin(barbershop_id)) with check (public.is_shop_admin(barbershop_id));

create policy club_usage_select on public.club_usage_history
  for select to authenticated
  using (exists (
    select 1 from public.club_subscriptions s
    where s.id = club_usage_history.subscription_id
      and (s.customer_id = (select auth.uid()) or public.is_shop_admin(s.barbershop_id))
  ));
create policy club_usage_admin_all on public.club_usage_history
  for all to authenticated
  using (exists (select 1 from public.club_subscriptions s
                 where s.id = club_usage_history.subscription_id and public.is_shop_admin(s.barbershop_id)))
  with check (exists (select 1 from public.club_subscriptions s
                      where s.id = club_usage_history.subscription_id and public.is_shop_admin(s.barbershop_id)));

-- ---------------------------------------------------------------------
-- 9. appointments
--    Cliente: vê os próprios e só pode cancelar. Criação do cliente é pela RPC.
-- ---------------------------------------------------------------------
create policy appointments_select on public.appointments
  for select to authenticated
  using (user_id = (select auth.uid()) or public.is_shop_admin(barbershop_id));

create policy appointments_admin_insert on public.appointments
  for insert to authenticated
  with check (public.is_shop_admin(barbershop_id));

create policy appointments_update on public.appointments
  for update to authenticated
  using (user_id = (select auth.uid()) or public.is_shop_admin(barbershop_id))
  with check (user_id = (select auth.uid()) or public.is_shop_admin(barbershop_id));

create policy appointments_admin_delete on public.appointments
  for delete to authenticated
  using (public.is_shop_admin(barbershop_id));

-- Cliente só pode mudar o status para 'cancelado', e nada mais
create or replace function public.appointments_client_guard()
returns trigger
language plpgsql security definer
set search_path = public
as $$
begin
  if not public.is_client_request() then return new; end if;
  if public.is_shop_admin(old.barbershop_id) and public.is_shop_admin(new.barbershop_id) then
    return new;
  end if;

  if new.status is distinct from 'cancelado' or old.status not in ('pendente', 'confirmado') then
    raise exception 'Cliente só pode cancelar o próprio agendamento' using errcode = '42501';
  end if;
  if (to_jsonb(new) - 'status') is distinct from (to_jsonb(old) - 'status') then
    raise exception 'Cliente só pode alterar o status do agendamento' using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists appointments_client_guard on public.appointments;
create trigger appointments_client_guard
  before update on public.appointments
  for each row execute function public.appointments_client_guard();

-- ---------------------------------------------------------------------
-- 10. RPC de criação de agendamento
--     Admin da barbearia: mesmo comportamento de antes.
--     Cliente: status/preço/duração/user_id definidos pelo banco e
--     crédito do plano debitado na mesma transação.
-- ---------------------------------------------------------------------
create or replace function public.create_appointment_safe(
  p_customer_name text, p_customer_phone text, p_service text, p_barber text,
  p_barber_id uuid, p_date date, p_time text, p_price numeric, p_original_price numeric,
  p_status text, p_barbershop_id uuid, p_user_id uuid default null,
  p_duration integer default null, p_created_by_admin boolean default false,
  p_tip_amount numeric default 0, p_payment_method text default null, p_venda_id uuid default null
)
returns json
language plpgsql security definer
set search_path = public
as $$
declare
  v_uid       uuid := auth.uid();
  v_is_admin  boolean;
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
begin
  if v_uid is null then
    return json_build_object('success', false, 'error', 'Faça login para agendar.');
  end if;

  if not exists (select 1 from barbers where id = p_barber_id and barbershop_id = p_barbershop_id) then
    return json_build_object('success', false, 'error', 'Profissional inválido.');
  end if;

  v_is_admin := public.is_shop_admin(p_barbershop_id);

  if not v_is_admin then
    if p_date < (now() at time zone 'America/Sao_Paulo')::date then
      return json_build_object('success', false, 'error', 'Data inválida.');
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

  v_start := (split_part(p_time, ':', 1)::integer * 60) + split_part(p_time, ':', 2)::integer;
  v_end   := v_start + v_duration;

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

  insert into appointments (
    customer_name, customer_phone, service, barber, barber_id,
    date, time, price, original_price, status, barbershop_id,
    user_id, duration, created_by_admin, tip_amount, payment_method, venda_id
  ) values (
    p_customer_name, p_customer_phone, p_service, p_barber, p_barber_id,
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
$$;

revoke execute on function public.create_appointment_safe(text, text, text, text, uuid, date, text, numeric, numeric, text, uuid, uuid, integer, boolean, numeric, text, uuid)
  from public, anon;
grant execute on function public.create_appointment_safe(text, text, text, text, uuid, date, text, numeric, numeric, text, uuid, uuid, integer, boolean, numeric, text, uuid)
  to authenticated;

-- ---------------------------------------------------------------------
-- 11. Horários ocupados para a tela de agendamento (sem nomes/telefones)
-- ---------------------------------------------------------------------
create or replace function public.get_busy_slots(p_barbershop_id uuid, p_from date default null)
returns table (barber_id uuid, barber text, date date, "time" text, duration integer)
language sql stable security definer
set search_path = public
as $$
  select a.barber_id, a.barber, a.date, a.time, coalesce(a.duration, 30)
    from appointments a
   where a.barbershop_id = p_barbershop_id
     and a.status <> 'cancelado'
     and a.date >= coalesce(p_from, (now() at time zone 'America/Sao_Paulo')::date);
$$;
grant execute on function public.get_busy_slots(uuid, date) to anon, authenticated;

-- check_admin() não é mais usado por nenhuma policy
revoke execute on function public.check_admin() from public, anon;

-- ---------------------------------------------------------------------
-- 12. Dados existentes
-- ---------------------------------------------------------------------
-- (Opcional) manter o admin extra da "barbearia imperio" como co-admin:
-- insert into public.barbershop_admins (barbershop_id, user_id)
-- values ('022d9fc6-3d4a-406a-ba4e-4f32fca71bcf', 'd1b53626-24d9-4e51-baad-2c170dd06f39')
-- on conflict do nothing;

-- Admin vinculado a barbearia que não administra vira cliente
update public.profiles p
   set role = 'client'
 where p.role = 'admin'
   and p.barbershop_id is not null
   and not public.is_admin_of(p.id, p.barbershop_id);

commit;
