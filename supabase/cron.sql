-- Scheduling for the trigger layer.
--
-- Run this ONCE in the Supabase SQL editor, after 0001_triggers.sql and after
-- the app is deployed. Replace <APP_URL> with your Vercel URL and <CRON_SECRET>
-- with the value from .env.local.
--
-- These post to the Next.js app rather than a Supabase Edge Function, so the
-- cron path runs the exact same TypeScript as the simulate endpoint — one
-- codebase, one deploy, no duplicated scoring logic in Deno.

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- Store the secret in Vault rather than inlining it in the job definition,
-- which is readable by anyone who can read cron.job.
-- select vault.create_secret('<CRON_SECRET>', 'bellwether_cron_secret');

-- Hourly on the hour, 14:00-21:00 UTC = 09:30-16:00 ET during EST, weekdays.
-- NOTE: pg_cron runs in UTC, so this window shifts one hour at the March DST
-- change. Move it to '0 13-20 * * 1-5' when the US goes to EDT.
select cron.schedule(
  'bellwether-poll',
  '0 14-21 * * 1-5',
  $$
  select net.http_post(
    url     := '<APP_URL>/api/cron/poll',
    headers := jsonb_build_object(
                 'Content-Type',  'application/json',
                 'Authorization', 'Bearer <CRON_SECRET>'
               ),
    body    := '{}'::jsonb
  );
  $$
);

-- Nightly at 22:00 UTC (17:00 ET), after the close: sigma recompute, FRED
-- levels, prune.
select cron.schedule(
  'bellwether-nightly',
  '0 22 * * 1-5',
  $$
  select net.http_post(
    url     := '<APP_URL>/api/cron/nightly',
    headers := jsonb_build_object(
                 'Content-Type',  'application/json',
                 'Authorization', 'Bearer <CRON_SECRET>'
               ),
    body    := '{}'::jsonb
  );
  $$
);

-- The autonomous loop. Every 15 minutes: claim any new trigger event, write the
-- brief, field the survey; then check whether an earlier survey's responses
-- have landed and publish the article.
--
-- Runs more often than the quote poll because its two phases are independent:
-- phase A only acts when an event is waiting, phase B only when a survey is old
-- enough to be worth $0.50 to check. Both are cost-capped in lib/newsroom/config.ts.
--
-- NOTE: set PIPELINE_REQUIRE_SECRET=1 in the app's environment before relying on
-- this, or the endpoint is open to anyone who finds it — and it spends money.
select cron.schedule(
  'bellwether-pipeline',
  '*/15 * * * *',
  $$
  select net.http_post(
    url     := '<APP_URL>/api/pipeline/run',
    headers := jsonb_build_object(
                 'Content-Type',  'application/json',
                 'Authorization', 'Bearer <CRON_SECRET>'
               ),
    body    := '{}'::jsonb
  );
  $$
);

-- Useful afterwards:
--   select * from cron.job;
--   select * from cron.job_run_details order by start_time desc limit 20;
--   select cron.unschedule('bellwether-poll');
