-- Daily email report send ledger and NZ-local scheduled Edge Function invocation.
create table if not exists public.daily_email_report_runs (
 report_date date primary key,
 status text not null check (status in ('sending','sent','failed')),
 started_at timestamptz not null default now(),
 sent_at timestamptz,
 error_message text check (error_message is null or length(error_message) <= 500)
);
alter table public.daily_email_report_runs enable row level security;
revoke all on public.daily_email_report_runs from anon, authenticated;
grant all on public.daily_email_report_runs to service_role;

-- Invoke hourly in UTC. The Edge Function sends only at 8:00 am Pacific/Auckland,
-- so New Zealand daylight-saving changes are handled by its timezone check.
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

select cron.schedule(
 'fate-found-daily-email-report',
 '0 * * * *',
 $$
 select net.http_post(
   url := (select decrypted_secret from vault.decrypted_secrets where name = 'fate_found_project_url') || '/functions/v1/daily-store-report',
   headers := jsonb_build_object(
     'Content-Type', 'application/json',
     'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'fate_found_daily_report_cron_secret')
   ),
   body := '{}'::jsonb
 ) as request_id;
 $$
);
