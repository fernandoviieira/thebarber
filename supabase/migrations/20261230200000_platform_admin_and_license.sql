-- Painel da plataforma (só o dono do BarbersPro) e licença valendo também para os clientes.
--
-- 1. platform_admins / is_platform_admin(): quem acessa /plataforma.
-- 2. shop_accepts_bookings(): licença em dia ou teste ativo, com 3 dias de tolerância depois
--    do vencimento. Fora disso, clientes não conseguem agendar (gatilho em appointments).
-- 3. ops_events: falhas registradas pelas edge functions (pagamento, WhatsApp, exclusão de conta).
-- 4. Consultas do painel: barbearias e situação da licença, erros do app, falhas e totais.
-- 5. platform_set_license(): liberar/estender licença à mão (pagamento por fora do Stripe).

-- ---------------------------------------------------------------------
-- 1. Administradores da plataforma
-- ---------------------------------------------------------------------
create table if not exists public.platform_admins (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.platform_admins enable row level security;
revoke all on table public.platform_admins from public, anon, authenticated;
grant all on table public.platform_admins to service_role;

insert into public.platform_admins (user_id)
select id from auth.users where lower(email) = 'blindvendas@gmail.com'
on conflict do nothing;

create or replace function public.is_platform_admin()
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $function$
  select auth.uid() is not null and exists (select 1 from platform_admins where user_id = auth.uid());
$function$;

revoke all on function public.is_platform_admin() from public, anon;
grant execute on function public.is_platform_admin() to authenticated, service_role;

-- Slug reservado para a rota do painel
alter table public.barbershops drop constraint barbershops_slug_not_reserved;
alter table public.barbershops
  add constraint barbershops_slug_not_reserved
  check (slug not in ('admin','login','profile','settings','create_barbershop','my_appointments','registrar',
                      'reset-password','clube','api','billing','privacidade','termos','plataforma'));

-- ---------------------------------------------------------------------
-- 2. Licença também para os clientes
-- ---------------------------------------------------------------------
-- Mesma regra de lib/auth.tsx (acceptsOnlineBooking): teste ou plano em dia, mais 3 dias.
create or replace function public.shop_accepts_bookings(p_barbershop uuid)
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $function$
  select exists (
    select 1 from barbershops b
     where b.id = p_barbershop
       and (   (b.subscription_status in ('active', 'past_due') and b.expires_at > now() - interval '3 days')
            or (b.trial_ends_at > now() - interval '3 days'))
  );
$function$;

grant execute on function public.shop_accepts_bookings(uuid) to anon, authenticated, service_role;

-- Cobre o RPC create_appointment_safe e qualquer outro caminho de insert do cliente.
-- Dono/admin da barbearia continua lançando (o painel tem o próprio bloqueio).
create or replace function public.appointments_license_guard()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if not public.is_client_request() then return new; end if;
  if public.is_shop_admin(new.barbershop_id) then return new; end if;
  if not public.shop_accepts_bookings(new.barbershop_id) then
    raise exception 'Esta barbearia não está recebendo agendamentos online no momento.'
      using errcode = 'P0001';
  end if;
  return new;
end;
$function$;

drop trigger if exists appointments_license_guard on public.appointments;
create trigger appointments_license_guard
  before insert on public.appointments
  for each row execute function public.appointments_license_guard();

-- ---------------------------------------------------------------------
-- 3. Falhas das edge functions
-- ---------------------------------------------------------------------
create table if not exists public.ops_events (
  id         bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  source     text not null,              -- stripe-webhook, send-reminders, send-whatsapp, delete-account...
  level      text not null default 'error' check (level in ('error', 'warning', 'info')),
  message    text not null,
  context    jsonb
);
create index if not exists ops_events_created_idx on public.ops_events (created_at desc);
alter table public.ops_events enable row level security;
revoke all on table public.ops_events from public, anon, authenticated;
grant all on table public.ops_events to service_role;

-- ---------------------------------------------------------------------
-- 4. Consultas do painel (todas exigem is_platform_admin)
-- ---------------------------------------------------------------------
create or replace function public.platform_shops()
returns table (
  id uuid,
  name text,
  slug text,
  phone text,
  owner_name text,
  owner_email text,
  created_at timestamptz,
  subscription_status text,
  current_plan text,
  trial_ends_at timestamptz,
  expires_at timestamptz,
  license_state text,
  accepts_bookings boolean,
  appointments_30d bigint,
  last_appointment date,
  barbers bigint,
  customers bigint
)
language plpgsql
stable
security definer
set search_path to 'public'
as $function$
begin
  if not public.is_platform_admin() then
    raise exception 'acesso restrito' using errcode = '42501';
  end if;

  return query
  select b.id, b.name, b.slug, b.phone,
         p.full_name, u.email::text,
         u.created_at,
         b.subscription_status, b.current_plan, b.trial_ends_at, b.expires_at,
         case
           when b.subscription_status in ('active', 'past_due') and b.expires_at > now() then 'em_dia'
           when b.trial_ends_at > now() then 'teste'
           when b.subscription_status = 'canceled' then 'cancelado'
           when b.current_plan is not null or b.subscription_id is not null
                or b.subscription_status in ('active', 'past_due') then 'inadimplente'
           else 'teste_vencido'
         end,
         public.shop_accepts_bookings(b.id),
         (select count(*) from appointments a
           where a.barbershop_id = b.id and a.created_at > now() - interval '30 days'),
         (select max(a.date) from appointments a where a.barbershop_id = b.id and a.status <> 'cancelado'),
         (select count(*) from barbers br where br.barbershop_id = b.id),
         (select count(*) from customers c where c.barbershop_id = b.id)
    from barbershops b
    left join auth.users u on u.id = b.owner_id
    left join profiles p on p.id = b.owner_id
   order by coalesce(b.expires_at, b.trial_ends_at) nulls last;
end;
$function$;

create or replace function public.platform_overview()
returns json
language plpgsql
stable
security definer
set search_path to 'public'
as $function$
begin
  if not public.is_platform_admin() then
    raise exception 'acesso restrito' using errcode = '42501';
  end if;

  return json_build_object(
    'users_total',        (select count(*) from auth.users),
    'users_7d',           (select count(*) from auth.users where created_at > now() - interval '7 days'),
    'users_30d',          (select count(*) from auth.users where created_at > now() - interval '30 days'),
    'shops_7d',           (select count(*) from barbershops b join auth.users u on u.id = b.owner_id
                            where u.created_at > now() - interval '7 days'),
    'appointments_7d',    (select count(*) from appointments where created_at > now() - interval '7 days'),
    'appointments_30d',   (select count(*) from appointments where created_at > now() - interval '30 days'),
    'client_errors_24h',  (select count(*) from client_errors where created_at > now() - interval '24 hours'),
    'ops_errors_24h',     (select count(*) from ops_events where level = 'error' and created_at > now() - interval '24 hours')
  );
end;
$function$;

create or replace function public.platform_client_errors(p_days integer default 7)
returns table (message text, url text, occurrences bigint, users bigint, last_seen timestamptz, release text)
language plpgsql
stable
security definer
set search_path to 'public'
as $function$
begin
  if not public.is_platform_admin() then
    raise exception 'acesso restrito' using errcode = '42501';
  end if;

  return query
  select e.message, max(e.url), count(*), count(distinct e.user_id), max(e.created_at), max(e.release)
    from client_errors e
   where e.created_at > now() - make_interval(days => least(greatest(coalesce(p_days, 7), 1), 30))
   group by e.message
   order by max(e.created_at) desc
   limit 100;
end;
$function$;

create or replace function public.platform_ops_events(p_days integer default 7)
returns table (created_at timestamptz, source text, level text, message text, context jsonb)
language plpgsql
stable
security definer
set search_path to 'public'
as $function$
begin
  if not public.is_platform_admin() then
    raise exception 'acesso restrito' using errcode = '42501';
  end if;

  return query
  select o.created_at, o.source, o.level, o.message, o.context
    from ops_events o
   where o.created_at > now() - make_interval(days => least(greatest(coalesce(p_days, 7), 1), 60))
   order by o.created_at desc
   limit 200;
end;
$function$;

-- ---------------------------------------------------------------------
-- 5. Licença manual (pagamento por Pix/WhatsApp, fora do Stripe)
-- ---------------------------------------------------------------------
create or replace function public.platform_set_license(p_barbershop uuid, p_expires_at timestamptz, p_plan text)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if not public.is_platform_admin() then
    raise exception 'acesso restrito' using errcode = '42501';
  end if;
  if p_expires_at is null then
    raise exception 'data de vencimento obrigatória' using errcode = '22023';
  end if;

  update barbershops
     set subscription_status = 'active',
         expires_at          = p_expires_at,
         current_plan        = coalesce(nullif(btrim(p_plan), ''), current_plan, 'Plano manual')
   where id = p_barbershop;
  if not found then
    raise exception 'barbearia não encontrada' using errcode = 'P0002';
  end if;

  insert into ops_events (source, level, message, context)
  values ('platform', 'info', 'Licença definida manualmente',
          jsonb_build_object('barbershop_id', p_barbershop, 'expires_at', p_expires_at, 'plan', p_plan, 'by', auth.uid()));
end;
$function$;

-- O billing guard desfaz mudanças de licença feitas com JWT de usuário; o dono da plataforma passa.
create or replace function public.barbershops_billing_guard()
returns trigger
language plpgsql
set search_path to 'public'
as $function$
begin
  if not public.is_client_request() then return new; end if;
  if tg_op = 'UPDATE' and public.is_platform_admin() then return new; end if;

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
$function$;

do $$
declare f text;
begin
  foreach f in array array['platform_shops()', 'platform_overview()', 'platform_client_errors(integer)',
                           'platform_ops_events(integer)', 'platform_set_license(uuid, timestamptz, text)']
  loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated, service_role', f);
  end loop;
end $$;
