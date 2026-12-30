-- LGPD: exclusão da conta pelo próprio usuário e páginas legais.
--
-- 1. /privacidade e /termos viram rotas do app: não podem ser slug de barbearia.
-- 2. delete_account_data: chamada só pela edge function delete-account (service_role), antes
--    de apagar o usuário do auth. Mantém o que a barbearia precisa guardar por obrigação
--    fiscal (atendimentos finalizados), mas sem vínculo com a conta; o resto é apagado ou
--    anonimizado. Perfil, lista de espera, vínculo de admin e assinatura do clube saem em
--    cascata quando o usuário é apagado do auth.

-- ---------------------------------------------------------------------
-- 1. Slugs reservados
-- ---------------------------------------------------------------------
alter table public.barbershops drop constraint barbershops_slug_not_reserved;
alter table public.barbershops
  add constraint barbershops_slug_not_reserved
  check (slug not in ('admin','login','profile','settings','create_barbershop','my_appointments','registrar',
                      'reset-password','clube','api','billing','privacidade','termos'));

-- ---------------------------------------------------------------------
-- 2. Exclusão dos dados da conta
-- ---------------------------------------------------------------------
-- Devolve 'ok' ou 'owner' (dono de barbearia: o encerramento passa pelo suporte, porque
-- apagar a conta apagaria os dados de todos os clientes da barbearia).
create or replace function public.delete_account_data(p_user uuid)
returns text
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_today date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  if p_user is null then
    raise exception 'usuário obrigatório' using errcode = '22023';
  end if;

  if exists (select 1 from barbershops where owner_id = p_user) then
    return 'owner';
  end if;

  -- Horários futuros: cancela e libera a vaga (o gatilho avisa a lista de espera)
  update appointments
     set status = 'cancelado'
   where user_id = p_user
     and status in ('pendente', 'confirmado')
     and date >= v_today;

  -- Agendamentos que não viraram atendimento: nada a guardar, anonimiza
  update appointments
     set customer_name = 'Cliente removido', customer_phone = '', user_id = null
   where user_id = p_user
     and status in ('pendente', 'confirmado', 'cancelado');

  -- Atendimentos realizados ficam com a barbearia (registro de venda), sem vínculo com a conta
  update appointments set user_id = null where user_id = p_user;

  update client_errors set user_id = null where user_id = p_user;

  return 'ok';
end;
$function$;

revoke all on function public.delete_account_data(uuid) from public, anon, authenticated;
grant execute on function public.delete_account_data(uuid) to service_role;
