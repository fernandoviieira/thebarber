\set QUIET on
\pset footer off
-- ---------- dados (como postgres, sem JWT) ----------
insert into auth.users (id, email) values
 ('a0000000-0000-0000-0000-000000000001','donoa@x'), ('b0000000-0000-0000-0000-000000000001','donob@x'),
 ('c0000000-0000-0000-0000-000000000001','cliente@x');
update profiles set full_name = 'teste' where false; -- trigger handle_new_user criou os profiles
insert into barbershops (id, name, slug, owner_id) values
 ('a1000000-0000-0000-0000-000000000000','Loja A','loja-a','a0000000-0000-0000-0000-000000000001'),
 ('b1000000-0000-0000-0000-000000000000','Loja B','loja-b','b0000000-0000-0000-0000-000000000001');
update profiles set role='admin', barbershop_id='a1000000-0000-0000-0000-000000000000' where id='a0000000-0000-0000-0000-000000000001';
update profiles set role='admin', barbershop_id='b1000000-0000-0000-0000-000000000000' where id='b0000000-0000-0000-0000-000000000001';
update profiles set role='client', barbershop_id='a1000000-0000-0000-0000-000000000000' where id='c0000000-0000-0000-0000-000000000001';
insert into barbers (id, name, barbershop_id) values ('ba000000-0000-0000-0000-000000000000','Zé','a1000000-0000-0000-0000-000000000000');
insert into services (name, price, duration, barbershop_id) values
 ('Corte',50,'30 min','a1000000-0000-0000-0000-000000000000'), ('Barba',30,'20 min','a1000000-0000-0000-0000-000000000000');
insert into club_plans (id, barbershop_id, name, price, limit_services, is_active) values ('f1000000-0000-0000-0000-000000000000','a1000000-0000-0000-0000-000000000000','Plano',99,1,true);
insert into club_subscriptions (barbershop_id, customer_id, plan_id, status, current_period_end) values ('a1000000-0000-0000-0000-000000000000','c0000000-0000-0000-0000-000000000001','f1000000-0000-0000-0000-000000000000','active', now() + interval '30 days');
insert into appointments (customer_name, customer_phone, service, barber, barber_id, date, time, price, status, barbershop_id, user_id) values
 ('Cliente','41999990000','Corte','Zé','ba000000-0000-0000-0000-000000000000', current_date + 1,'09:00',50,'pendente','a1000000-0000-0000-0000-000000000000','c0000000-0000-0000-0000-000000000001'),
 ('Balcao','41988880000','Corte','Zé','ba000000-0000-0000-0000-000000000000', current_date + 1,'10:00',50,'confirmado','a1000000-0000-0000-0000-000000000000', null);
insert into inventory (name, barbershop_id, current_stock) values ('Pomada','b1000000-0000-0000-0000-000000000000',5);
\set ON_ERROR_STOP 0
\set VERBOSITY terse

\echo '##### CLIENTE C #####'
\set cli 'set local role authenticated; set local request.jwt.claims = ''{"sub":"c0000000-0000-0000-0000-000000000001","role":"authenticated","email":"cliente@x"}'';'
\echo '1. ve so os proprios agendamentos (esperado 1)'
begin; :cli select count(*) from appointments; commit;
\echo '2. tenta virar admin da Loja A (esperado ERRO)'
begin; :cli update profiles set role='admin' where id='c0000000-0000-0000-0000-000000000001'; commit;
\echo '3. ve perfis de outros (esperado 1 = so o proprio)'
begin; :cli select count(*) from profiles; commit;
\echo '4. RPC com preco 1 e status finalizado (esperado: success, preco 80, pendente, duracao 50, user=C)'
begin; :cli select create_appointment_safe('Cliente','41999990000','Corte, Barba','Zé','ba000000-0000-0000-0000-000000000000',current_date+1,'14:00',1,1,'finalizado','a1000000-0000-0000-0000-000000000000','b0000000-0000-0000-0000-000000000001',5,true,100,'pix',null)->>'success' as ok; commit;
select price, original_price, status, duration, user_id = 'c0000000-0000-0000-0000-000000000001' as user_ok, created_by_admin, tip_amount from appointments where time='14:00';
\echo '5. RPC com plano (esperado success, preco 0, 1 uso registrado)'
begin; :cli select create_appointment_safe('Cliente','41999990000','Corte','Zé','ba000000-0000-0000-0000-000000000000',current_date+2,'09:00',50,50,'pendente','a1000000-0000-0000-0000-000000000000',null,30,false,0,'plano',null)->>'success' as ok; commit;
select price, payment_method, (select count(*) from club_usage_history) as usos from appointments where date=current_date+2;
\echo '6. plano sem credito (esperado erro de credito)'
begin; :cli select create_appointment_safe('Cliente','41999990000','Corte','Zé','ba000000-0000-0000-0000-000000000000',current_date+2,'11:00',50,50,'pendente','a1000000-0000-0000-0000-000000000000',null,30,false,0,'plano',null)->>'error' as erro; commit;
\echo '7. horario em conflito (esperado erro de conflito)'
begin; :cli select create_appointment_safe('Cliente','41999990000','Corte','Zé','ba000000-0000-0000-0000-000000000000',current_date+1,'09:10',50,50,'pendente','a1000000-0000-0000-0000-000000000000',null,30,false,0,null,null)->>'error' as erro; commit;
\echo '8. muda o preco do proprio agendamento (esperado ERRO)'
begin; :cli update appointments set price=0 where time='09:00' and date=current_date+1; commit;
\echo '9. cancela o proprio (esperado UPDATE 1)'
\set QUIET off
begin; :cli update appointments set status='cancelado' where time='09:00' and date=current_date+1; commit;
\echo '10. cancela agendamento de balcao (esperado UPDATE 0)'
begin; :cli update appointments set status='cancelado' where user_id is null; commit;
\set QUIET on
\echo '11. cria assinatura para si mesmo (esperado ERRO de RLS)'
begin; :cli insert into club_subscriptions (barbershop_id, customer_id, plan_id, status, current_period_end) values ('a1000000-0000-0000-0000-000000000000','c0000000-0000-0000-0000-000000000001','f1000000-0000-0000-0000-000000000000','active', now() + interval '30 days'); commit;
\echo '12. le estoque de outra loja / grava despesa (esperado 0 e ERRO)'
begin; :cli select count(*) from inventory; commit;
begin; :cli insert into expenses (barbershop_id, description, amount) values ('a1000000-0000-0000-0000-000000000000','x',1); commit;

\echo '##### DONO A #####'
\set donoa 'set local role authenticated; set local request.jwt.claims = ''{"sub":"a0000000-0000-0000-0000-000000000001","role":"authenticated"}'';'
\echo '13. estende a propria licenca para 2099 (esperado: nome muda, expires nao)'
begin; :donoa update barbershops set name='Loja A2', expires_at='2099-01-01', subscription_status='active' where id='a1000000-0000-0000-0000-000000000000'; commit;
select name, subscription_status, expires_at > now() + interval '1 year' as licenca_estendida from barbershops where id='a1000000-0000-0000-0000-000000000000';
\echo '14. ve agendamentos da loja (esperado 4: todos da Loja A) e perfil do cliente (esperado 2)'
begin; :donoa select (select count(*) from appointments) as agend, (select count(*) from profiles) as perfis; commit;
\echo '15. cria barbeiro na Loja B (esperado ERRO)'
begin; :donoa insert into barbers (name, barbershop_id) values ('Intruso','b1000000-0000-0000-0000-000000000000'); commit;
\echo '16. le estoque da Loja B (esperado 0)'
begin; :donoa select count(*) from inventory; commit;
\echo '17. le stripe_customer_id (esperado ERRO de permissao)'
begin; :donoa select stripe_customer_id from barbershops limit 1; commit;

\echo '##### VISITANTE (anon) #####'
\set anon 'set local role anon; set local request.jwt.claims = ''{"role":"anon"}'';'
\echo '18. le agendamentos (esperado 0) e cancela balcao (esperado UPDATE 0)'
begin; :anon select count(*) from appointments; commit;
\set QUIET off
begin; :anon update appointments set status='cancelado' where user_id is null; commit;
\set QUIET on
\echo '19. horarios ocupados (esperado 2+ linhas, sem nome/telefone)'
begin; :anon select * from get_busy_slots('a1000000-0000-0000-0000-000000000000', current_date); commit;
\echo '20. RPC de agendamento como anon (esperado ERRO de permissao)'
begin; :anon select create_appointment_safe('x','x','Corte','Zé','ba000000-0000-0000-0000-000000000000',current_date+1,'15:00',1,1,'pendente','a1000000-0000-0000-0000-000000000000'); commit;

\echo '##### CADASTRO / NOVA BARBEARIA #####'
\echo '21. signup com metadata role=admin e barbershop_id da Loja A (esperado: admin, barbershop nulo)'
insert into auth.users (id, email, raw_user_meta_data) values ('d0000000-0000-0000-0000-000000000001','novo@x','{"role":"admin","barbershop_id":"a1000000-0000-0000-0000-000000000000"}');
select role, barbershop_id from profiles where id='d0000000-0000-0000-0000-000000000001';
\echo '22. novo dono cria loja com trial ate 2099 e status active (esperado trialing, ~20 dias)'
\set novo 'set local role authenticated; set local request.jwt.claims = ''{"sub":"d0000000-0000-0000-0000-000000000001","role":"authenticated"}'';'
begin; :novo insert into barbershops (id, name, slug, owner_id, subscription_status, trial_ends_at, expires_at) values ('d1000000-0000-0000-0000-000000000000','Loja D','loja-d','d0000000-0000-0000-0000-000000000001','active','2099-01-01','2099-01-01'); commit;
select subscription_status, (trial_ends_at - now())::interval(0) as trial from barbershops where id='d1000000-0000-0000-0000-000000000000';
\echo '23. novo dono vira admin da propria loja (esperado UPDATE ok) e da Loja A (esperado ERRO)'
begin; :novo update profiles set barbershop_id='d1000000-0000-0000-0000-000000000000' where id='d0000000-0000-0000-0000-000000000001'; commit;
begin; :novo update profiles set barbershop_id='a1000000-0000-0000-0000-000000000000' where id='d0000000-0000-0000-0000-000000000001'; commit;
\echo '24. cria barbearia com slug reservado "admin" (esperado ERRO de constraint)'
begin; :novo insert into barbershops (name, slug, owner_id) values ('X','admin','d0000000-0000-0000-0000-000000000001'); commit;
