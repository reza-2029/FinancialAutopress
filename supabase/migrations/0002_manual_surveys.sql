-- Manual surveys: the /survey prototype.
--
-- Independent of the trigger layer — no foreign keys to it, no shared columns.
-- Paste into the Supabase SQL editor and run.

create table if not exists manual_surveys (
  id                    uuid primary key default gen_random_uuid(),
  created_at            timestamptz not null default now(),

  -- what was asked, and of whom
  question              text not null,
  emails                text[] not null default '{}',

  -- Flashpoint's own identifiers. Both are UUIDs and they are NOT
  -- interchangeable: survey_id addresses the survey, conversation_id threads
  -- follow-up calls and satisfies the confirm gate.
  flashpoint_survey_id  text,
  conversation_id       text,
  public_url            text,

  sent                  boolean not null default false,

  -- results, kept twice on purpose: the readable summary for the page, and the
  -- full payload so a later pipeline can parse counts without re-paying $0.50.
  results_text          text,
  results_raw           jsonb,
  results_at            timestamptz,

  -- what the agent did, and what it cost
  agent_log             jsonb not null default '[]'::jsonb,
  spent_usd             numeric not null default 0,
  error                 text
);

create index if not exists manual_surveys_created_idx
  on manual_surveys (created_at desc);

create index if not exists manual_surveys_flashpoint_idx
  on manual_surveys (flashpoint_survey_id);

-- Deny by default. Supabase leaves RLS off for tables made via SQL, which would
-- make this world-readable to anyone holding the publishable key. The secret key
-- the server uses bypasses RLS, so nothing in the app is affected.
alter table manual_surveys enable row level security;
