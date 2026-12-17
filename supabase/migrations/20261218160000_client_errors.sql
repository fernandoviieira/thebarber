-- Registro de erros do app (navegador dos clientes e donos).
-- Só o backend lê (sem policy de SELECT); o app grava pela RPC log_client_error.
create table if not exists public.client_errors (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  user_id uuid default auth.uid(),
  message text not null,
  stack text,
  url text,
  context jsonb,
  user_agent text,
  release text
);

create index if not exists client_errors_created_at_idx on public.client_errors (created_at desc);

alter table public.client_errors enable row level security;
revoke all on table public.client_errors from anon, authenticated;

create or replace function public.log_client_error(
  p_message text,
  p_stack text default null,
  p_url text default null,
  p_context jsonb default null,
  p_user_agent text default null,
  p_release text default null
) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_msg text := left(coalesce(nullif(btrim(p_message), ''), '(sem mensagem)'), 1000);
begin
  -- teto global contra abuso: no máximo 2000 registros por hora
  if (select count(*) from client_errors where created_at > now() - interval '1 hour') >= 2000 then
    return;
  end if;

  -- o mesmo erro, na mesma página e para o mesmo usuário, conta uma vez por minuto
  if exists (
    select 1 from client_errors
     where created_at > now() - interval '1 minute'
       and message = v_msg
       and url is not distinct from left(p_url, 500)
       and user_id is not distinct from auth.uid()
  ) then
    return;
  end if;

  insert into client_errors (message, stack, url, context, user_agent, release)
  values (
    v_msg,
    left(p_stack, 4000),
    left(p_url, 500),
    case when p_context is null or pg_column_size(p_context) > 4000 then null else p_context end,
    left(p_user_agent, 300),
    left(p_release, 50)
  );

  -- limpeza ocasional: guarda só os últimos 30 dias
  if random() < 0.02 then
    delete from client_errors where created_at < now() - interval '30 days';
  end if;
end;
$$;

revoke all on function public.log_client_error(text, text, text, jsonb, text, text) from public;
grant execute on function public.log_client_error(text, text, text, jsonb, text, text) to anon, authenticated;
