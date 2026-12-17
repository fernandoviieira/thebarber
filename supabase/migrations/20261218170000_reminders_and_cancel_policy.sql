-- Lembrete automático por WhatsApp e regra de antecedência para cancelamento.

-- Configurações por barbearia
--   reminder_hours: quantas horas antes do horário o cliente recebe o lembrete (0 = desligado)
--   min_cancel_hours: antecedência mínima para o cliente cancelar pelo app (0 = a qualquer momento)
alter table public.barbershop_settings
  add column if not exists reminder_hours integer not null default 2,
  add column if not exists min_cancel_hours integer not null default 0;

alter table public.barbershop_settings
  drop constraint if exists barbershop_settings_reminder_hours_check,
  add constraint barbershop_settings_reminder_hours_check check (reminder_hours between 0 and 24),
  drop constraint if exists barbershop_settings_min_cancel_hours_check,
  add constraint barbershop_settings_min_cancel_hours_check check (min_cancel_hours between 0 and 72);

-- Marca o lembrete já enviado (evita mandar duas vezes)
alter table public.appointments add column if not exists reminder_sent_at timestamptz;

-- Horário do agendamento como timestamp no fuso da barbearia (Brasília)
create or replace function public.appointment_starts_at(p_date date, p_time text)
returns timestamp
language sql
immutable
as $$
  select p_date + (nullif(btrim(p_time), '')::time);
$$;

-- Reserva os lembretes que vencem agora e devolve os dados para envio.
-- A marcação e a leitura acontecem no mesmo UPDATE: duas execuções simultâneas nunca pegam o mesmo agendamento.
create or replace function public.claim_due_reminders()
returns table (
  id uuid,
  barbershop_id uuid,
  shop_name text,
  customer_name text,
  customer_phone text,
  service text,
  barber text,
  date date,
  "time" text
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_now timestamp := now() at time zone 'America/Sao_Paulo';
begin
  return query
  with due as (
    select a.id
      from appointments a
      left join barbershop_settings st on st.barbershop_id = a.barbershop_id
     where a.status in ('pendente', 'confirmado')
       and a.reminder_sent_at is null
       and coalesce(btrim(a.customer_phone), '') <> ''
       and a.date between v_now::date and v_now::date + 1
       and coalesce(st.reminder_hours, 2) > 0
       and public.appointment_starts_at(a.date, a.time) > v_now
       and public.appointment_starts_at(a.date, a.time) <= v_now + make_interval(hours => coalesce(st.reminder_hours, 2))
       -- quem acabou de agendar já recebeu a confirmação; não precisa de lembrete logo em seguida
       and a.created_at < now() - interval '1 hour'
     for update of a skip locked
  )
  update appointments a
     set reminder_sent_at = now()
    from due, barbershops b
   where a.id = due.id
     and b.id = a.barbershop_id
  returning a.id, a.barbershop_id, b.name, a.customer_name, a.customer_phone, a.service, a.barber, a.date, a.time;
end;
$$;

revoke all on function public.claim_due_reminders() from public, anon, authenticated;
grant execute on function public.claim_due_reminders() to service_role;

-- Cliente: só cancela o próprio agendamento, só o status, e respeitando a antecedência mínima da loja
create or replace function public.appointments_client_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_min_hours integer;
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
