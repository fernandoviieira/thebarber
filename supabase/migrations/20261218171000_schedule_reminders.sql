-- Agenda o envio dos lembretes a cada 10 minutos (pg_cron + pg_net chamando a edge function send-reminders).
-- A URL do projeto e o segredo compartilhado ficam no Vault (nomes: project_url, cron_secret);
-- o mesmo segredo é configurado na função como CRON_SECRET.
-- Em bancos sem pg_cron (teste local/CI) a migração apenas avisa e segue.
do $do$
begin
  if not exists (select 1 from pg_available_extensions where name = 'pg_cron')
     or not exists (select 1 from pg_available_extensions where name = 'pg_net') then
    raise notice 'pg_cron/pg_net indisponíveis: lembretes não agendados neste banco';
    return;
  end if;

  create extension if not exists pg_cron;
  create extension if not exists pg_net with schema extensions;

  perform cron.unschedule(jobid) from cron.job where jobname = 'send-whatsapp-reminders';

  perform cron.schedule(
    'send-whatsapp-reminders',
    '*/10 * * * *',
    $cmd$
      select net.http_post(
        url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/send-reminders',
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')
        ),
        body := '{}'::jsonb,
        timeout_milliseconds := 30000
      );
    $cmd$
  );
end;
$do$;
