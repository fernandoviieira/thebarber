-- Funções legadas sem uso (nenhum código, policy, trigger ou outra função as chama)
drop function if exists public.check_admin();
drop function if exists public.check_appointment_validity(timestamp without time zone, uuid);
