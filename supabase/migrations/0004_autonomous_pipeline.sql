-- Wires the trigger layer to the survey + article pipeline.
--
-- Adds the links that make a story traceable end to end:
--   events -> manual_surveys -> bellwether_articles
--
-- Paste into the Supabase SQL editor and run.

-- A survey now knows which market event commissioned it.
alter table manual_surveys
  add column if not exists event_id uuid references events(id) on delete set null;

-- Fetching results costs $0.50 a go, so bound the polling.
alter table manual_surveys
  add column if not exists results_attempts int not null default 0;

alter table manual_surveys
  add column if not exists sent_at timestamptz;

-- An article knows the event too, so the newspaper can show the trigger.
alter table bellwether_articles
  add column if not exists event_id uuid references events(id) on delete set null;

create index if not exists manual_surveys_event_idx on manual_surveys (event_id);
create index if not exists bellwether_articles_event_idx on bellwether_articles (event_id);

-- The pipeline needs to find events mid-flight, not just unclaimed ones.
create index if not exists events_status_created_idx on events (status, created_at desc);
