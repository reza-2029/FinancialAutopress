-- Articles: AI-written, survey-backed newspaper pieces.
--
-- Named `bellwether_articles` rather than `articles` because a different
-- `articles` table already exists in this database. `create table if not
-- exists` silently skipped creation against it, which surfaced only as a
-- confusing "column does not exist" error — so this takes its own name and
-- leaves that table untouched.
--
-- Paste into the Supabase SQL editor and run.

create table if not exists bellwether_articles (
  id              uuid primary key default gen_random_uuid(),
  created_at      timestamptz not null default now(),

  -- which survey this was written from
  survey_id       uuid references manual_surveys(id) on delete set null,

  -- the piece itself
  headline        text not null,
  standfirst      text,
  body_markdown   text not null,
  methodology     text,

  -- the cohort splits the writer actually leaned on, kept structured so a
  -- later dashboard can chart them without re-reading the prose
  cohort_findings jsonb not null default '[]'::jsonb,

  -- provenance: which model wrote it, what it cost, and the whole response
  model           text not null,
  input_tokens    int,
  output_tokens   int,
  raw_response    jsonb,

  error           text
);

create index if not exists bellwether_articles_created_idx
  on bellwether_articles (created_at desc);
create index if not exists bellwether_articles_survey_idx
  on bellwether_articles (survey_id);

-- Deny by default, like the other tables. The server uses the secret key,
-- which bypasses RLS; the publishable key gets nothing.
alter table bellwether_articles enable row level security;
