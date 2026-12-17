-- Comissão e despesas (vales) dos barbeiros deixam de ser públicas.
-- Etapa 2 de 2: a tabela barbers passa a ser lida só por admins da barbearia (policy barbers_admin_all);
-- cliente e visitante usam a RPC get_shop_barbers (etapa 1).
drop policy if exists barbers_select_public on public.barbers;
