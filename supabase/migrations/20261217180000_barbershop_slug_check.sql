-- Slug de barbearia: formato de URL e sem colidir com rotas do app (lib/routes.ts)
alter table public.barbershops
  add constraint barbershops_slug_format
    check (slug ~ '^[a-z0-9_-]{1,80}$'),
  add constraint barbershops_slug_not_reserved
    check (slug not in ('admin', 'login', 'profile', 'settings', 'create_barbershop',
                        'my_appointments', 'registrar', 'reset-password', 'clube', 'api'));
