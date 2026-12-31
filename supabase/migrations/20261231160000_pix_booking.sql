-- Pix no agendamento, com a chave Pix da própria barbearia.
-- O dinheiro vai direto do cliente para a conta da barbearia: o app só monta o QR Code
-- (BR Code estático com o valor) e o dono marca na agenda quando o Pix cair.
--
-- barbershops.pix_mode:
--   off      -> sem Pix no agendamento
--   optional -> o cliente pode pagar o valor do serviço adiantado
--   deposit  -> sinal obrigatório (pix_deposit_percent do valor) para segurar o horário
--
-- appointments:
--   pix_due         -> valor pedido pelo Pix (definido pelo banco na criação, nunca pelo cliente)
--   pix_required    -> true quando é sinal obrigatório
--   pix_reported_at -> o cliente tocou em "Já fiz o Pix" (só aviso; quem confirma é o dono)
--   pix_paid_at     -> o dono confirmou que o Pix caiu

alter table public.barbershops
  add column if not exists pix_mode text not null default 'off',
  add column if not exists pix_deposit_percent integer not null default 30,
  add column if not exists pix_key text,
  add column if not exists pix_name text,
  add column if not exists pix_city text,
  add column if not exists pix_prompt_dismissed_at timestamptz;

alter table public.barbershops drop constraint if exists barbershops_pix_check;
alter table public.barbershops
  add constraint barbershops_pix_check check (
    pix_mode in ('off', 'optional', 'deposit')
    and pix_deposit_percent between 10 and 100
    and (pix_key is null or length(pix_key) between 5 and 77)
    and (pix_name is null or length(pix_name) between 2 and 25)
    and (pix_city is null or length(pix_city) between 2 and 15)
    and (pix_mode = 'off' or (pix_key is not null and pix_name is not null and pix_city is not null))
  );

-- A tela de agendamento (pública) precisa da chave para montar o QR Code; a chave Pix já é
-- um dado que a barbearia mostra a qualquer cliente.
grant select (pix_mode, pix_deposit_percent, pix_key, pix_name, pix_city)
  on table public.barbershops to anon, authenticated;
grant select (pix_prompt_dismissed_at) on table public.barbershops to authenticated;

alter table public.appointments
  add column if not exists pix_due numeric(10, 2),
  add column if not exists pix_required boolean not null default false,
  add column if not exists pix_reported_at timestamptz,
  add column if not exists pix_paid_at timestamptz;

-- Valor do Pix calculado pelo banco, a partir do preço já validado pela RPC de agendamento
create or replace function public.appointments_pix_defaults()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_shop record;
begin
  new.pix_reported_at := null;
  if public.is_client_request() and not public.is_shop_admin(new.barbershop_id) then
    new.pix_paid_at := null;
  end if;

  -- Lançado pela barbearia (balcão, encaixe): sem Pix
  if coalesce(new.created_by_admin, false)
     or (public.is_client_request() and public.is_shop_admin(new.barbershop_id)) then
    new.pix_due := null;
    new.pix_required := false;
    return new;
  end if;

  select pix_mode, pix_deposit_percent, pix_key into v_shop
    from barbershops where id = new.barbershop_id;

  if found and v_shop.pix_mode in ('optional', 'deposit')
     and nullif(btrim(coalesce(v_shop.pix_key, '')), '') is not null
     and coalesce(new.price, 0) > 0 then
    new.pix_required := v_shop.pix_mode = 'deposit';
    new.pix_due := case
      when v_shop.pix_mode = 'deposit' then round(new.price * v_shop.pix_deposit_percent / 100.0, 2)
      else round(new.price, 2)
    end;
  else
    new.pix_due := null;
    new.pix_required := false;
  end if;
  return new;
end;
$$;

drop trigger if exists appointments_pix_defaults on public.appointments;
create trigger appointments_pix_defaults
  before insert on public.appointments
  for each row execute function public.appointments_pix_defaults();

-- Cliente: pode cancelar o próprio agendamento (como antes, com a antecedência mínima da loja)
-- ou avisar que fez o Pix, e nada mais. Base: 20261218170000_reminders_and_cancel_policy.sql
create or replace function public.appointments_client_guard()
returns trigger
language plpgsql security definer
set search_path = public
as $$
declare
  v_min_hours integer;
begin
  if not public.is_client_request() then return new; end if;
  if public.is_shop_admin(old.barbershop_id) and public.is_shop_admin(new.barbershop_id) then
    return new;
  end if;

  -- "Já fiz o Pix": só uma vez, só com Pix pedido e ainda não confirmado, sem mexer em mais nada
  if new.pix_reported_at is distinct from old.pix_reported_at then
    if old.pix_reported_at is not null or new.pix_reported_at is null
       or old.pix_due is null or old.pix_paid_at is not null
       or old.status not in ('pendente', 'confirmado') then
      raise exception 'Não é possível avisar o Pix deste agendamento' using errcode = '42501';
    end if;
    new.pix_reported_at := now();
    if (to_jsonb(new) - 'pix_reported_at') is distinct from (to_jsonb(old) - 'pix_reported_at') then
      raise exception 'Cliente só pode avisar o Pix' using errcode = '42501';
    end if;
    return new;
  end if;

  if new.status is distinct from 'cancelado' or old.status not in ('pendente', 'confirmado') then
    raise exception 'Cliente só pode cancelar o próprio agendamento' using errcode = '42501';
  end if;
  if (to_jsonb(new) - 'status') is distinct from (to_jsonb(old) - 'status') then
    raise exception 'Cliente só pode alterar o status do agendamento' using errcode = '42501';
  end if;

  select coalesce(min_cancel_hours, 0) into v_min_hours
    from barbershop_settings where barbershop_id = old.barbershop_id;

  if coalesce(v_min_hours, 0) > 0
     and public.appointment_starts_at(old.date, old.time)
         < (now() at time zone 'America/Sao_Paulo') + make_interval(hours => v_min_hours) then
    raise exception 'Cancelamento pelo app só até % h antes do horário. Fale com a barbearia.', v_min_hours
      using errcode = 'P0001';
  end if;

  return new;
end;
$$;
