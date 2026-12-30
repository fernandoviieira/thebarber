-- Logo da barbearia: imagem no bucket público shop-logos, na pasta <barbershop_id>/.
-- A tabela guarda só o caminho do arquivo (logo_path), nunca uma URL livre:
-- o app monta a URL pública a partir do caminho, então ninguém aponta a logo para outro site.

alter table public.barbershops
  add column if not exists logo_path text,
  add column if not exists logo_prompt_dismissed_at timestamptz;

alter table public.barbershops
  drop constraint if exists barbershops_logo_path_check;
alter table public.barbershops
  add constraint barbershops_logo_path_check
  check (logo_path is null or logo_path ~ ('^' || id::text || '/[A-Za-z0-9._-]{1,80}$'));

-- a tabela usa permissão de leitura por coluna
grant select (logo_path) on table public.barbershops to anon, authenticated;
grant select (logo_prompt_dismissed_at) on table public.barbershops to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('shop-logos', 'shop-logos', true, 1048576, array['image/webp', 'image/png', 'image/jpeg'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Só quem administra a barbearia grava na pasta dela: <uuid da barbearia>/<nome do arquivo>
create or replace function public.can_manage_shop_logo(p_name text)
returns boolean
language sql stable security definer
set search_path = public
as $$
  select coalesce(p_name, '') ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[A-Za-z0-9._-]{1,80}$'
     and public.is_shop_admin(split_part(p_name, '/', 1)::uuid);
$$;

revoke all on function public.can_manage_shop_logo(text) from public, anon;
grant execute on function public.can_manage_shop_logo(text) to authenticated, service_role;

drop policy if exists shop_logos_select_admin on storage.objects;
drop policy if exists shop_logos_insert_admin on storage.objects;
drop policy if exists shop_logos_update_admin on storage.objects;
drop policy if exists shop_logos_delete_admin on storage.objects;

-- leitura pública vem do bucket ser público; esta política só serve para o dono listar/apagar os próprios arquivos
create policy shop_logos_select_admin on storage.objects for select to authenticated
  using (bucket_id = 'shop-logos' and public.can_manage_shop_logo(name));
create policy shop_logos_insert_admin on storage.objects for insert to authenticated
  with check (bucket_id = 'shop-logos' and public.can_manage_shop_logo(name));
create policy shop_logos_update_admin on storage.objects for update to authenticated
  using (bucket_id = 'shop-logos' and public.can_manage_shop_logo(name))
  with check (bucket_id = 'shop-logos' and public.can_manage_shop_logo(name));
create policy shop_logos_delete_admin on storage.objects for delete to authenticated
  using (bucket_id = 'shop-logos' and public.can_manage_shop_logo(name));
