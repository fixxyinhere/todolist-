-- Orbit — reminder push setup. Run once in Supabase: SQL Editor > New query > paste > Run.
-- Before running, replace the two placeholders at the bottom:
--   __PROJECT_URL__  your Project URL, e.g. https://abcdefghijkl.supabase.co
--   __CRON_SECRET__  the CRON_SECRET value you also set in Edge Functions > Secrets

create extension if not exists pg_cron;
create extension if not exists pg_net;

create table if not exists public.push_subscriptions (
  id             uuid primary key default gen_random_uuid(),
  endpoint       text not null unique,
  p256dh         text not null,
  auth           text not null,
  enabled        boolean not null default true,
  times          text[] not null default '{08:00,20:00}',
  days           int[] not null default '{0,1,2,3,4,5,6}',
  timezone       text not null default 'Asia/Jakarta',
  skip_when_done boolean not null default true,
  pending        int not null default 0,
  last_sent_slot text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

-- Locked down: no policies, so the public Data API can neither read nor write it.
-- Only the Edge Functions reach it, through the database connection Supabase gives them.
alter table public.push_subscriptions enable row level security;
revoke all on public.push_subscriptions from anon, authenticated;

-- Secrets for the scheduler, kept in Vault rather than in the job text.
select vault.create_secret('__PROJECT_URL__', 'orbit_project_url')
where not exists (select 1 from vault.secrets where name = 'orbit_project_url');
select vault.create_secret('__CRON_SECRET__', 'orbit_cron_secret')
where not exists (select 1 from vault.secrets where name = 'orbit_cron_secret');

-- Every 5 minutes, ask the orbit-send function to deliver whatever reminders are due.
select cron.unschedule('orbit-reminders') where exists (select 1 from cron.job where jobname = 'orbit-reminders');
select cron.schedule(
  'orbit-reminders',
  '*/5 * * * *',
  $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'orbit_project_url') || '/functions/v1/orbit-send',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'orbit_cron_secret')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 20000
  );
  $$
);
