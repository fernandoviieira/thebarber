-- Dados de vitrine dos barbeiros (sem comissão e despesas) para cliente e visitante.
-- Etapa 1 de 2: cria a RPC; a etapa 2 (20261218191000) remove a leitura pública da tabela,
-- depois que o app já estiver usando get_shop_barbers.

create or replace function public.get_shop_barbers(p_barbershop_id uuid)
returns table (
  id uuid,
  name text,
  photo text,
  rating numeric,
  specialties text[],
  work_days jsonb
)
language sql
stable
security definer
set search_path = public
as $$
  select b.id, b.name, b.photo, b.rating::numeric, b.specialties, b.work_days::jsonb
    from barbers b
   where b.barbershop_id = p_barbershop_id
   order by b.name;
$$;

revoke all on function public.get_shop_barbers(uuid) from public;
grant execute on function public.get_shop_barbers(uuid) to anon, authenticated;
