-- Lista de espera: o cliente pede para ser avisado se abrir um horário num dia (e, opcionalmente, com um barbeiro).
-- Quando um agendamento desse dia é cancelado ou apagado, a entrada é marcada (opening_at) e o
-- job de lembretes (send-reminders) envia o aviso pelo WhatsApp uma única vez (notified_at).

create table if not exists public.waitlist (
  id uuid primary key default gen_random_uuid(),
  barbershop_id uuid not null references public.barbershops(id) on delete cascade,
  barber_id uuid references public.barbers(id) on delete cascade,
  date date not null,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  customer_name text,
  customer_phone text not null,
  created_at timestamptz not null default now(),
  opening_at timestamptz,
  notified_at timestamptz
);

create unique index if not exists waitlist_unique_request
  on public.waitlist (user_id, barbershop_id, date, coalesce(barber_id, '00000000-0000-0000-0000-000000000000'::uuid));
create index if not exists waitlist_lookup_idx on public.waitlist (barbershop_id, date) where notified_at is null;

alter table public.waitlist enable row level security;

drop policy if exists waitlist_select on public.waitlist;
create policy waitlist_select on public.waitlist for select to authenticated
  using (user_id = (select auth.uid()) or public.is_shop_admin(barbershop_id));

drop policy if exists waitlist_delete on public.waitlist;
create policy waitlist_delete on public.waitlist for delete to authenticated
  using (user_id = (select auth.uid()) or public.is_shop_admin(barbershop_id));

-- Inserção só pela RPC join_waitlist (valida data, barbeiro e telefone)
revoke insert, update on public.waitlist from anon, authenticated;

create or replace function public.join_waitlist(
  p_barbershop_id uuid,
  p_date date,
  p_barber_id uuid default null,
  p_phone text default null
) returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_name text;
  v_phone text;
  v_today date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  if v_uid is null then
    return json_build_object('success', false, 'error', 'Faça login para entrar na lista de espera.');
  end if;
  if p_date is null or p_date < v_today or p_date > v_today + 60 then
    return json_build_object('success', false, 'error', 'Data inválida.');
  end if;
  if not exists (select 1 from barbershops where id = p_barbershop_id) then
    return json_build_object('success', false, 'error', 'Barbearia inválida.');
  end if;
  if p_barber_id is not null
     and not exists (select 1 from barbers where id = p_barber_id and barbershop_id = p_barbershop_id) then
    return json_build_object('success', false, 'error', 'Profissional inválido.');
  end if;

  select full_name, phone into v_name, v_phone from profiles where id = v_uid;
  v_phone := coalesce(nullif(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), ''),
                      nullif(regexp_replace(coalesce(v_phone, ''), '\D', '', 'g'), ''));
  if v_phone is null or length(v_phone) < 10 or length(v_phone) > 13 then
    return json_build_object('success', false, 'error', 'Informe um WhatsApp válido para receber o aviso.');
  end if;

  -- limite contra abuso: até 10 pedidos ativos por cliente
  if (select count(*) from waitlist where user_id = v_uid and notified_at is null and date >= v_today) >= 10 then
    return json_build_object('success', false, 'error', 'Você já tem muitos pedidos na lista de espera.');
  end if;

  insert into waitlist (barbershop_id, barber_id, date, user_id, customer_name, customer_phone)
  values (p_barbershop_id, p_barber_id, p_date, v_uid, v_name, v_phone)
  on conflict (user_id, barbershop_id, date, coalesce(barber_id, '00000000-0000-0000-0000-000000000000'::uuid))
  do update set customer_phone = excluded.customer_phone, opening_at = null, notified_at = null, created_at = now();

  return json_build_object('success', true);
end;
$$;

revoke all on function public.join_waitlist(uuid, date, uuid, text) from public, anon;
grant execute on function public.join_waitlist(uuid, date, uuid, text) to authenticated;

-- Cancelou ou apagou um agendamento futuro: marca quem espera vaga naquele dia
create or replace function public.waitlist_mark_opening()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_old record := old;
begin
  if tg_op = 'UPDATE' then
    if not (new.status = 'cancelado' and old.status in ('pendente', 'confirmado')) then
      return new;
    end if;
  elsif old.status not in ('pendente', 'confirmado') then
    return old;
  end if;

  if v_old.date >= (now() at time zone 'America/Sao_Paulo')::date then
    update waitlist w
       set opening_at = now()
     where w.barbershop_id = v_old.barbershop_id
       and w.date = v_old.date
       and (w.barber_id is null or w.barber_id = v_old.barber_id)
       and w.notified_at is null
       and w.opening_at is null
       and w.user_id is distinct from v_old.user_id;
  end if;

  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

drop trigger if exists waitlist_mark_opening on public.appointments;
create trigger waitlist_mark_opening
  after update of status or delete on public.appointments
  for each row execute function public.waitlist_mark_opening();

-- Reserva os avisos de vaga pendentes (mesma ideia de claim_due_reminders)
create or replace function public.claim_waitlist_openings()
returns table (
  id uuid,
  shop_name text,
  shop_slug text,
  barber_name text,
  customer_name text,
  customer_phone text,
  date date
)
language plpgsql
security definer
set search_path = public
as $$
begin
  return query
  with due as (
    select w.id
      from waitlist w
     where w.opening_at is not null
       and w.notified_at is null
       and w.date >= (now() at time zone 'America/Sao_Paulo')::date
     for update of w skip locked
  )
  update waitlist w
     set notified_at = now()
    from due
   where w.id = due.id
  returning
    w.id,
    (select b.name from barbershops b where b.id = w.barbershop_id),
    (select b.slug from barbershops b where b.id = w.barbershop_id),
    (select br.name from barbers br where br.id = w.barber_id),
    w.customer_name,
    w.customer_phone,
    w.date;
end;
$$;

revoke all on function public.claim_waitlist_openings() from public, anon, authenticated;
grant execute on function public.claim_waitlist_openings() to service_role;
