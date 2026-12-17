-- /billing é rota do app (retorno do portal do Stripe): não pode ser slug de barbearia.
alter table public.barbershops drop constraint barbershops_slug_not_reserved;
alter table public.barbershops
  add constraint barbershops_slug_not_reserved
  check (slug not in ('admin','login','profile','settings','create_barbershop','my_appointments','registrar','reset-password','clube','api','billing'));
