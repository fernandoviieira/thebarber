-- Preço de fundador (Mensal Fundador, R$ 69,90/mês) só para as 10 primeiras barbearias pagantes.
-- Uma vaga fica ocupada enquanto a assinatura de fundador estiver valendo (active ou past_due).
-- O create-checkout consulta esta função antes de vender; a tela de planos e a página inicial mostram as vagas.

create or replace function public.founder_slots_left()
returns integer
language sql stable security definer
set search_path = public
as $$
  select greatest(0, 10 - count(*))::integer
    from public.barbershops
   where current_plan = 'Mensal Fundador'
     and subscription_status in ('active', 'past_due');
$$;

revoke all on function public.founder_slots_left() from public;
grant execute on function public.founder_slots_left() to anon, authenticated, service_role;
