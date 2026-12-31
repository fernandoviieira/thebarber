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
select name, subscription_status, coalesce(expires_at > now() + interval '1 year', false) as licenca_estendida from barbershops where id='a1000000-0000-0000-0000-000000000000';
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
begin; :anon select count(distinct r::text) >= 2 as tem_linhas, string_agg(distinct k, ',' order by k) as colunas from get_busy_slots('a1000000-0000-0000-0000-000000000000', current_date) r, jsonb_object_keys(to_jsonb(r)) k; commit;
\echo '20. RPC de agendamento como anon (esperado ERRO de permissao)'
begin; :anon select create_appointment_safe('x','x','Corte','Zé','ba000000-0000-0000-0000-000000000000',current_date+1,'15:00',1,1,'pendente','a1000000-0000-0000-0000-000000000000'); commit;

\echo '##### CADASTRO / NOVA BARBEARIA #####'
\echo '21. signup com metadata role=admin e barbershop_id da Loja A (esperado: admin, barbershop nulo)'
insert into auth.users (id, email, raw_user_meta_data) values ('d0000000-0000-0000-0000-000000000001','novo@x','{"role":"admin","barbershop_id":"a1000000-0000-0000-0000-000000000000"}');
select role, barbershop_id from profiles where id='d0000000-0000-0000-0000-000000000001';
\echo '22. novo dono cria loja com trial ate 2099 e status active (esperado trialing, ~20 dias)'
\set novo 'set local role authenticated; set local request.jwt.claims = ''{"sub":"d0000000-0000-0000-0000-000000000001","role":"authenticated"}'';'
begin; :novo insert into barbershops (id, name, slug, owner_id, subscription_status, trial_ends_at, expires_at) values ('d1000000-0000-0000-0000-000000000000','Loja D','loja-d','d0000000-0000-0000-0000-000000000001','active','2099-01-01','2099-01-01'); commit;
select subscription_status, trial_ends_at - now() between interval '19 days' and interval '21 days' as trial_de_20_dias from barbershops where id='d1000000-0000-0000-0000-000000000000';
\echo '23. novo dono vira admin da propria loja (esperado UPDATE ok) e da Loja A (esperado ERRO)'
begin; :novo update profiles set barbershop_id='d1000000-0000-0000-0000-000000000000' where id='d0000000-0000-0000-0000-000000000001'; commit;
begin; :novo update profiles set barbershop_id='a1000000-0000-0000-0000-000000000000' where id='d0000000-0000-0000-0000-000000000001'; commit;
\echo '24. cria barbearia com slug reservado "admin" (esperado ERRO de constraint)'
begin; :novo insert into barbershops (name, slug, owner_id) values ('X','admin','d0000000-0000-0000-0000-000000000001'); commit;

\echo '##### REGISTRO DE ERROS #####'
\echo '25. anon registra erro e repete (esperado 1 registro) e tenta ler a tabela (esperado ERRO de permissao)'
begin; :anon select log_client_error('boom', 'stack', '/x'); select log_client_error('boom', 'stack', '/x'); commit;
select count(*) as registros from client_errors;
begin; :anon select count(*) from client_errors; commit;
\echo '26. cliente tenta ler os erros (esperado ERRO de permissao)'
begin; :cli select count(*) from client_errors; commit;

\echo '##### LEMBRETES E CANCELAMENTO #####'
insert into barbers (id, name, barbershop_id) values ('bb000000-0000-0000-0000-000000000000','Lembrete','a1000000-0000-0000-0000-000000000000');
insert into appointments (customer_name, customer_phone, service, barber, barber_id, date, time, price, status, barbershop_id, user_id, created_at) values
 ('Lembrar','41977770000','Corte','Lembrete','bb000000-0000-0000-0000-000000000000', ((now() at time zone 'America/Sao_Paulo') + interval '1 hour')::date, to_char((now() at time zone 'America/Sao_Paulo') + interval '1 hour','HH24:MI'),50,'pendente','a1000000-0000-0000-0000-000000000000','c0000000-0000-0000-0000-000000000001', now() - interval '2 hours'),
 ('Recente','41977770001','Corte','Lembrete','bb000000-0000-0000-0000-000000000000', ((now() at time zone 'America/Sao_Paulo') + interval '90 minutes')::date, to_char((now() at time zone 'America/Sao_Paulo') + interval '90 minutes','HH24:MI'),50,'pendente','a1000000-0000-0000-0000-000000000000',null, now()),
 ('Longe','41977770002','Corte','Lembrete','bb000000-0000-0000-0000-000000000000', current_date + 5,'09:00',50,'pendente','a1000000-0000-0000-0000-000000000000','c0000000-0000-0000-0000-000000000001', now() - interval '2 hours');
\echo '27. cliente chama claim_due_reminders (esperado ERRO de permissao)'
begin; :cli select * from claim_due_reminders(); commit;
\echo '28. backend reserva lembretes (esperado so "Lembrar", com nome da loja) e repete (esperado 0)'
select customer_name, shop_name from claim_due_reminders();
select count(*) as de_novo from claim_due_reminders();
\echo '29. loja exige 24h para cancelar: cliente cancela o de daqui a 1h (esperado ERRO) e o de daqui a 5 dias (esperado UPDATE 1)'
insert into barbershop_settings (barbershop_id, min_cancel_hours) values ('a1000000-0000-0000-0000-000000000000', 24);
begin; :cli update appointments set status='cancelado' where customer_name='Lembrar'; commit;
\set QUIET off
begin; :cli update appointments set status='cancelado' where customer_name='Longe'; commit;
\set QUIET on
\echo '30. dono configura lembrete de 48h (esperado ERRO de constraint)'
begin; :donoa update barbershop_settings set reminder_hours = 48 where barbershop_id='a1000000-0000-0000-0000-000000000000'; commit;

\echo '##### LISTA DE ESPERA #####'
update profiles set phone = '41966660000', full_name = 'Cliente C' where id = 'c0000000-0000-0000-0000-000000000001';
\echo '31. anon entra na lista (esperado ERRO de permissao) e cliente insere direto na tabela (esperado ERRO de permissao)'
begin; :anon select join_waitlist('a1000000-0000-0000-0000-000000000000', current_date + 3); commit;
begin; :cli insert into waitlist (barbershop_id, date, customer_phone) values ('a1000000-0000-0000-0000-000000000000', current_date + 3, '41966660000'); commit;
\echo '32. cliente entra na lista: dia valido (esperado true, telefone do perfil), data passada e barbeiro de outra loja (esperado erros)'
begin; :cli select join_waitlist('a1000000-0000-0000-0000-000000000000', current_date + 3)->>'success' as ok; commit;
begin; :cli select join_waitlist('a1000000-0000-0000-0000-000000000000', current_date - 2)->>'error' as erro; commit;
begin; :cli select join_waitlist('b1000000-0000-0000-0000-000000000000', current_date + 3, 'ba000000-0000-0000-0000-000000000000')->>'error' as erro; commit;
begin; :cli select count(*) as meus, max(customer_phone) as fone from waitlist; commit;
\echo '33. dono B nao ve a lista da Loja A (esperado 0); dono A ve (esperado 1)'
\set donob 'set local role authenticated; set local request.jwt.claims = ''{"sub":"b0000000-0000-0000-0000-000000000001","role":"authenticated"}'';'
begin; :donob select count(*) from waitlist; commit;
begin; :donoa select count(*) from waitlist; commit;
\echo '34. cancelamento em outro dia nao abre vaga; no mesmo dia abre; aviso sai uma vez (esperado 0, depois "Cliente C | loja-a", depois 0)'
insert into appointments (customer_name, customer_phone, service, barber, barber_id, date, time, price, status, barbershop_id) values
 ('Outro dia','41955550000','Corte','Zé','ba000000-0000-0000-0000-000000000000', current_date + 4,'09:00',50,'pendente','a1000000-0000-0000-0000-000000000000'),
 ('Mesmo dia','41955550001','Corte','Zé','ba000000-0000-0000-0000-000000000000', current_date + 3,'09:00',50,'pendente','a1000000-0000-0000-0000-000000000000');
update appointments set status = 'cancelado' where customer_name = 'Outro dia';
select count(*) as avisos from claim_waitlist_openings();
delete from appointments where customer_name = 'Mesmo dia';
select customer_name, shop_slug from claim_waitlist_openings();
select count(*) as de_novo from claim_waitlist_openings();
\echo '35. cliente chama claim_waitlist_openings (esperado ERRO de permissao)'
begin; :cli select * from claim_waitlist_openings(); commit;

\echo '##### COMISSAO DOS BARBEIROS #####'
update barbers set commission_rate = 50, expenses = 120 where id = 'ba000000-0000-0000-0000-000000000000';
\echo '36. visitante e cliente leem a tabela barbers (esperado 0 e 0)'
begin; :anon select count(*) from barbers; commit;
begin; :cli select count(*) from barbers; commit;
\echo '37. visitante usa get_shop_barbers (esperado 2 barbeiros, colunas sem comissao/despesas)'
begin; :anon select count(distinct r.id) as barbeiros, string_agg(distinct k, ',' order by k) as colunas from get_shop_barbers('a1000000-0000-0000-0000-000000000000') r, jsonb_object_keys(to_jsonb(r)) k; commit;
\echo '38. dono A le comissao e despesas do Ze (esperado 50 e 120); dono B nao ve barbeiros da Loja A (esperado 0)'
begin; :donoa select commission_rate, expenses from barbers where id = 'ba000000-0000-0000-0000-000000000000'; commit;
begin; :donob select count(*) from barbers where barbershop_id = 'a1000000-0000-0000-0000-000000000000'; commit;

\echo '##### ANTI-ABUSO #####'
\echo '39. cliente com o mesmo e-mail de um cadastro de customers da Loja B (esperado 0)'
insert into customers (barbershop_id, name, phone, email) values ('b1000000-0000-0000-0000-000000000000','Vitima','41933330000','cliente@x');
begin; :cli select count(*) from customers; commit;
\echo '40. nome com link, nome com quebra de linha longa e telefone com texto (esperado 3 erros)'
begin; :cli select create_appointment_safe('Promo acesse bit.ly/x','41999990000','Corte','Zé','ba000000-0000-0000-0000-000000000000',current_date+3,'15:00',50,50,'pendente','a1000000-0000-0000-0000-000000000000')->>'error' as erro; commit;
begin; :cli select create_appointment_safe(E'Oi\n' || repeat('spam ', 20),'41999990000','Corte','Zé','ba000000-0000-0000-0000-000000000000',current_date+3,'15:00',50,50,'pendente','a1000000-0000-0000-0000-000000000000')->>'error' as erro; commit;
begin; :cli select create_appointment_safe('Cliente','compre ja 41999990000','Corte','Zé','ba000000-0000-0000-0000-000000000000',current_date+3,'15:00',50,50,'pendente','a1000000-0000-0000-0000-000000000000')->>'error' as erro; commit;
\echo '41. data daqui a 90 dias e horario 25:00 (esperado Data invalida e Horario invalido)'
begin; :cli select create_appointment_safe('Cliente','(41) 99999-0000','Corte','Zé','ba000000-0000-0000-0000-000000000000',current_date+90,'15:00',50,50,'pendente','a1000000-0000-0000-0000-000000000000')->>'error' as erro; commit;
begin; :cli select create_appointment_safe('Cliente','(41) 99999-0000','Corte','Zé','ba000000-0000-0000-0000-000000000000',current_date+3,'25:00',50,50,'pendente','a1000000-0000-0000-0000-000000000000')->>'error' as erro; commit;
\echo '42. cliente ja tem 3 agendamentos em aberto na Loja A (esperado erro de limite)'
begin; :cli select count(*) as abertos from appointments where status in ('pendente','confirmado') and date >= current_date; commit;
begin; :cli select create_appointment_safe('Cliente','(41) 99999-0000','Corte','Zé','ba000000-0000-0000-0000-000000000000',current_date+3,'15:00',50,50,'pendente','a1000000-0000-0000-0000-000000000000')->>'error' as erro; commit;
\echo '43. com vaga no limite: fora do horario da loja (21:00), fora do expediente do Ze (13:00) e no expediente (esperado 2 erros e true)'
update appointments set status = 'cancelado' where user_id = 'c0000000-0000-0000-0000-000000000001' and time = '14:00';
update barbers set work_days = (select jsonb_object_agg(d::text, '{"active":true,"start":"09:00","end":"12:00"}'::jsonb) from generate_series(0,6) d) where id = 'ba000000-0000-0000-0000-000000000000';
begin; :cli select create_appointment_safe('Cliente','(41) 99999-0000','Corte','Zé','ba000000-0000-0000-0000-000000000000',current_date+3,'21:00',50,50,'pendente','a1000000-0000-0000-0000-000000000000')->>'error' as erro; commit;
begin; :cli select create_appointment_safe('Cliente','(41) 99999-0000','Corte','Zé','ba000000-0000-0000-0000-000000000000',current_date+3,'13:00',50,50,'pendente','a1000000-0000-0000-0000-000000000000')->>'error' as erro; commit;
begin; :cli select create_appointment_safe('  Cliente   C  ','(41) 99999-0000','Corte','Zé','ba000000-0000-0000-0000-000000000000',current_date+3,'10:00',50,50,'pendente','a1000000-0000-0000-0000-000000000000')->>'success' as ok; commit;
select customer_name, customer_phone from appointments where date = current_date + 3 and time = '10:00';
\echo '44. dono A agenda balcao sem telefone e fora do expediente (esperado true: regras de cliente nao valem para o admin)'
begin; :donoa select create_appointment_safe('Balcao 2','Balcão','Corte','Zé','ba000000-0000-0000-0000-000000000000',current_date+3,'19:00',50,50,'confirmado','a1000000-0000-0000-0000-000000000000')->>'success' as ok; commit;
\echo '45. cliente chama claim_whatsapp_notification (esperado ERRO de permissao)'
begin; :cli select claim_whatsapp_notification((select id from appointments where date = current_date + 3 and time = '10:00'), 'created'); commit;
\echo '46. backend reserva o aviso: ok, depois already_sent; cancelamento separado: ok'
select claim_whatsapp_notification((select id from appointments where date = current_date + 3 and time = '10:00'), 'created') as primeiro;
select claim_whatsapp_notification((select id from appointments where date = current_date + 3 and time = '10:00'), 'created') as segundo;
select claim_whatsapp_notification((select id from appointments where date = current_date + 3 and time = '10:00'), 'cancelled') as cancelamento;
\echo '47. loja com 40 avisos na ultima hora (esperado rate_limited); Loja B nao e afetada (esperado ok)'
insert into appointments (customer_name, customer_phone, service, barber, date, time, price, status, barbershop_id, notified_created_at)
 select 'Lote', '41900000000', 'Corte', 'Zé', current_date + 10, '09:00', 50, 'finalizado', 'a1000000-0000-0000-0000-000000000000', now() from generate_series(1, 40);
select claim_whatsapp_notification((select id from appointments where customer_name = 'Balcao 2'), 'created') as loja_a;
insert into appointments (id, customer_name, customer_phone, service, barber, date, time, price, status, barbershop_id) values
 ('e0000000-0000-0000-0000-000000000001', 'Loja B', '41900000001', 'Corte', 'X', current_date + 1, '09:00', 50, 'pendente', 'b1000000-0000-0000-0000-000000000000');
select claim_whatsapp_notification('e0000000-0000-0000-0000-000000000001', 'created') as loja_b;
\echo '48. cliente cancela o agendamento ja notificado (esperado UPDATE 1: as marcas de aviso nao travam o cancelamento)'
\set QUIET off
begin; :cli update appointments set status='cancelado' where date = current_date + 3 and time = '10:00'; commit;
\set QUIET on

\echo '##### ANALISE COM IA #####'
\echo '49. backend grava a analise do dia e repete o mesmo dia (esperado ERRO de chave duplicada)'
insert into ai_insights (barbershop_id, day, insight) values ('a1000000-0000-0000-0000-000000000000', current_date, 'ok');
insert into ai_insights (barbershop_id, day) values ('a1000000-0000-0000-0000-000000000000', current_date);
\echo '50. dono, cliente e visitante leem ou gravam ai_insights (esperado ERRO de permissao nos 3)'
begin; :donoa select count(*) from ai_insights; commit;
begin; :cli insert into ai_insights (barbershop_id, day) values ('a1000000-0000-0000-0000-000000000000', current_date + 1); commit;
begin; :anon select count(*) from ai_insights; commit;

\echo '##### LGPD: EXCLUSAO DE CONTA #####'
insert into appointments (customer_name, customer_phone, service, barber, barber_id, date, time, price, status, barbershop_id, user_id) values
 ('Feito','41999990000','Corte','Zé','ba000000-0000-0000-0000-000000000000', current_date - 5,'09:00',50,'finalizado','a1000000-0000-0000-0000-000000000000','c0000000-0000-0000-0000-000000000001');
\echo '51. cliente chama delete_account_data direto (esperado ERRO de permissao)'
begin; :cli select delete_account_data('c0000000-0000-0000-0000-000000000001'); commit;
\echo '52. backend tenta excluir dados do dono A (esperado owner)'
select delete_account_data('a0000000-0000-0000-0000-000000000001') as dono;
\echo '53. backend exclui dados do cliente C (esperado ok; 0 vinculados, 0 abertos, atendimento finalizado mantido com nome)'
select delete_account_data('c0000000-0000-0000-0000-000000000001') as resultado;
select count(*) filter (where user_id = 'c0000000-0000-0000-0000-000000000001') as vinculados,
       count(*) filter (where customer_name = 'Cliente removido' and status in ('pendente','confirmado')) as abertos,
       count(*) filter (where customer_name = 'Cliente removido') > 0 as anonimizou,
       max(customer_name) filter (where customer_name = 'Feito' and user_id is null) as atendimento_mantido
  from appointments;
\echo '54. apaga o usuario C do auth (esperado DELETE 1; perfil, clube, uso do clube e lista de espera somem)'
\set QUIET off
delete from auth.users where id = 'c0000000-0000-0000-0000-000000000001';
\set QUIET on
select (select count(*) from profiles where id = 'c0000000-0000-0000-0000-000000000001') as perfil,
       (select count(*) from club_subscriptions where customer_id = 'c0000000-0000-0000-0000-000000000001') as clube,
       (select count(*) from waitlist where user_id = 'c0000000-0000-0000-0000-000000000001') as espera;
\echo '55. slug "privacidade" para barbearia (esperado ERRO de constraint)'
begin; :novo insert into barbershops (name, slug, owner_id) values ('X','privacidade','d0000000-0000-0000-0000-000000000001'); commit;

\echo '##### LICENCA E PAINEL DA PLATAFORMA #####'
insert into auth.users (id, email) values ('e1000000-0000-0000-0000-000000000001','cliente.e@x');
\set cle 'set local role authenticated; set local request.jwt.claims = ''{"sub":"e1000000-0000-0000-0000-000000000001","role":"authenticated"}'';'
insert into barbers (id, name, barbershop_id, work_days) values ('bf000000-0000-0000-0000-000000000000','Beto','b1000000-0000-0000-0000-000000000000', null);
insert into services (name, price, duration, barbershop_id) values ('Corte',40,'30 min','b1000000-0000-0000-0000-000000000000');
\echo '56. teste da Loja B venceu ha 5 dias: anon consulta (esperado false) e cliente agenda (esperado ERRO de licenca)'
update barbershops set trial_ends_at = now() - interval '5 days', subscription_status = 'trialing' where id = 'b1000000-0000-0000-0000-000000000000';
begin; :anon select shop_accepts_bookings('b1000000-0000-0000-0000-000000000000') as aceita; commit;
begin; :cle select create_appointment_safe('Cliente E','(41) 97777-0000','Corte','Beto','bf000000-0000-0000-0000-000000000000',current_date+2,'10:00',40,40,'pendente','b1000000-0000-0000-0000-000000000000')->>'success' as ok; commit;
\echo '57. dono B lanca na propria loja vencida (esperado true: o painel tem bloqueio proprio)'
begin; :donob select create_appointment_safe('Balcao','Balcão','Corte','Beto','bf000000-0000-0000-0000-000000000000',current_date+2,'11:00',40,40,'confirmado','b1000000-0000-0000-0000-000000000000')->>'success' as ok; commit;
\echo '58. dentro dos 3 dias de tolerancia (venceu ha 2 dias): cliente agenda (esperado true)'
update barbershops set trial_ends_at = now() - interval '2 days' where id = 'b1000000-0000-0000-0000-000000000000';
begin; :cle select create_appointment_safe('Cliente E','(41) 97777-0000','Corte','Beto','bf000000-0000-0000-0000-000000000000',current_date+2,'14:00',40,40,'pendente','b1000000-0000-0000-0000-000000000000')->>'success' as ok; commit;
\echo '59. cliente e dono A chamam o painel (esperado ERRO acesso restrito nos 2) e leem ops_events (esperado ERRO de permissao)'
begin; :cle select count(*) from platform_shops(); commit;
begin; :donoa select platform_overview(); commit;
begin; :donoa select count(*) from ops_events; commit;
\echo '60. dono B vira admin da plataforma: ve as 3 lojas com a situacao da licenca'
insert into platform_admins (user_id) values ('b0000000-0000-0000-0000-000000000001');
begin; :donob select name, license_state, accepts_bookings, appointments_30d >= 0 as tem_contagem, owner_email from platform_shops() order by name; commit;
begin; :donob select (platform_overview()->>'users_total')::int >= 4 as tem_usuarios; commit;
\echo '61. dono B libera a licenca da Loja B por 1 mes (esperado active, Mensal PRO, aceita agendamento) e registra no ops_events'
begin; :donob select platform_set_license('b1000000-0000-0000-0000-000000000000', now() + interval '1 month', 'Mensal PRO'); commit;
select subscription_status, current_plan, shop_accepts_bookings(id) as aceita from barbershops where id = 'b1000000-0000-0000-0000-000000000000';
begin; :donob select source, level, message from platform_ops_events(7); commit;
\echo '62. dono A tenta liberar a propria licenca direto na tabela (esperado: status nao muda)'
begin; :donoa update barbershops set subscription_status = 'active', expires_at = now() + interval '10 years' where id = 'a1000000-0000-0000-0000-000000000000'; commit;
select subscription_status, coalesce(expires_at > now() + interval '1 year', false) as estendeu from barbershops where id = 'a1000000-0000-0000-0000-000000000000';

\echo '##### LOGO DA BARBEARIA #####'
\echo '63. dono A grava a logo na pasta da propria loja (esperado INSERT 0 1 e logo_path salvo)'
\set QUIET off
begin; :donoa insert into storage.objects (bucket_id, name) values ('shop-logos', 'a1000000-0000-0000-0000-000000000000/logo-1.webp'); commit;
\set QUIET on
begin; :donoa update barbershops set logo_path = 'a1000000-0000-0000-0000-000000000000/logo-1.webp', logo_prompt_dismissed_at = now() where id = 'a1000000-0000-0000-0000-000000000000'; commit;
select logo_path, logo_prompt_dismissed_at is not null as dispensou from barbershops where id = 'a1000000-0000-0000-0000-000000000000';
\echo '64. dono A tenta gravar na pasta da Loja B e cliente na pasta da Loja A (esperado ERRO de RLS nos 2)'
begin; :donoa insert into storage.objects (bucket_id, name) values ('shop-logos', 'b1000000-0000-0000-0000-000000000000/logo.webp'); commit;
begin; :cle insert into storage.objects (bucket_id, name) values ('shop-logos', 'a1000000-0000-0000-0000-000000000000/x.webp'); commit;
\echo '65. dono A aponta a logo para fora da propria pasta (esperado ERRO de constraint nos 2)'
begin; :donoa update barbershops set logo_path = 'https://outro.site/logo.png' where id = 'a1000000-0000-0000-0000-000000000000'; commit;
begin; :donoa update barbershops set logo_path = 'b1000000-0000-0000-0000-000000000000/logo.webp' where id = 'a1000000-0000-0000-0000-000000000000'; commit;
\echo '66. visitante le a logo da loja (esperado o caminho) e dono B nao altera a logo da Loja A (esperado: nao muda)'
begin; :anon select logo_path from barbershops where id = 'a1000000-0000-0000-0000-000000000000'; commit;
begin; :donob update barbershops set logo_path = null where id = 'a1000000-0000-0000-0000-000000000000'; commit;
select logo_path is not null as manteve from barbershops where id = 'a1000000-0000-0000-0000-000000000000';

\echo '##### PRECO DE FUNDADOR #####'
\echo '67. visitante consulta as vagas (esperado 10)'
begin; :anon select founder_slots_left() as vagas; commit;
\echo '68. Loja A vira fundadora ativa (esperado 9) e depois cancela (esperado 10)'
update barbershops set current_plan = 'Mensal Fundador', subscription_status = 'active' where id = 'a1000000-0000-0000-0000-000000000000';
begin; :anon select founder_slots_left() as vagas; commit;
update barbershops set subscription_status = 'canceled' where id = 'a1000000-0000-0000-0000-000000000000';
begin; :anon select founder_slots_left() as vagas; commit;

\echo '##### PIX NO AGENDAMENTO #####'
\echo '69. dono B liga o sinal de 50% sem chave (esperado ERRO de constraint) e depois com chave (esperado UPDATE 1)'
begin; :donob update barbershops set pix_mode = 'deposit', pix_deposit_percent = 50 where id = 'b1000000-0000-0000-0000-000000000000'; commit;
\set QUIET off
begin; :donob update barbershops set pix_mode = 'deposit', pix_deposit_percent = 50, pix_key = '+5541999990000', pix_name = 'Loja B', pix_city = 'Curitiba' where id = 'b1000000-0000-0000-0000-000000000000'; commit;
\set QUIET on
\echo '70. visitante le a chave Pix da loja (esperado a chave)'
begin; :anon select pix_mode, pix_deposit_percent, pix_key from barbershops where id = 'b1000000-0000-0000-0000-000000000000'; commit;
\echo '71. cliente E agenda Corte de R$ 40 (esperado sinal de 20.00 obrigatorio, valor calculado pelo banco)'
begin; :cle select create_appointment_safe('Cliente E','(41) 97777-0000','Corte','Beto','bf000000-0000-0000-0000-000000000000',current_date+3,'10:00',1,1,'pendente','b1000000-0000-0000-0000-000000000000')->>'success' as ok; commit;
begin; :cle select price, pix_due, pix_required, pix_reported_at, pix_paid_at from appointments where user_id = 'e1000000-0000-0000-0000-000000000001' and date = current_date+3 and time = '10:00'; commit;
\echo '72. cliente E tenta se dar o Pix como recebido e tenta zerar o valor (esperado ERRO nos 2)'
begin; :cle update appointments set pix_paid_at = now() where user_id = 'e1000000-0000-0000-0000-000000000001' and date = current_date+3; commit;
begin; :cle update appointments set pix_due = 0 where user_id = 'e1000000-0000-0000-0000-000000000001' and date = current_date+3; commit;
\echo '73. cliente E avisa que fez o Pix (esperado: grava a hora do servidor) e avisa de novo (esperado ERRO)'
begin; :cle update appointments set pix_reported_at = '2000-01-01' where user_id = 'e1000000-0000-0000-0000-000000000001' and date = current_date+3; commit;
select pix_reported_at > now() - interval '1 minute' as hora_do_servidor from appointments where user_id = 'e1000000-0000-0000-0000-000000000001' and date = current_date+3;
begin; :cle update appointments set pix_reported_at = now() where user_id = 'e1000000-0000-0000-0000-000000000001' and date = current_date+3; commit;
\echo '74. dono B confirma que o Pix caiu (esperado pago)'
begin; :donob update appointments set pix_paid_at = now() where barbershop_id = 'b1000000-0000-0000-0000-000000000000' and date = current_date+3; commit;
select pix_paid_at is not null as pago from appointments where user_id = 'e1000000-0000-0000-0000-000000000001' and date = current_date+3;
\echo '75. dono B lanca no balcao (esperado sem Pix: pix_due vazio)'
begin; :donob select create_appointment_safe('Balcao','Balcão','Corte','Beto','bf000000-0000-0000-0000-000000000000',current_date+3,'11:00',40,40,'confirmado','b1000000-0000-0000-0000-000000000000')->>'success' as ok; commit;
select pix_due, pix_required from appointments where barbershop_id = 'b1000000-0000-0000-0000-000000000000' and date = current_date+3 and time = '11:00';
\echo '76. Pix opcional: cliente E agenda (esperado 40.00, nao obrigatorio)'
update barbershops set pix_mode = 'optional' where id = 'b1000000-0000-0000-0000-000000000000';
begin; :cle select create_appointment_safe('Cliente E','(41) 97777-0000','Corte','Beto','bf000000-0000-0000-0000-000000000000',current_date+3,'15:00',40,40,'pendente','b1000000-0000-0000-0000-000000000000')->>'success' as ok; commit;
select pix_due, pix_required from appointments where user_id = 'e1000000-0000-0000-0000-000000000001' and date = current_date+3 and time = '15:00';
\echo '77. cliente E cancela o proprio agendamento (esperado: continua funcionando)'
begin; :cle update appointments set status = 'cancelado' where user_id = 'e1000000-0000-0000-0000-000000000001' and date = current_date+3 and time = '15:00'; commit;
select status from appointments where user_id = 'e1000000-0000-0000-0000-000000000001' and date = current_date+3 and time = '15:00';
