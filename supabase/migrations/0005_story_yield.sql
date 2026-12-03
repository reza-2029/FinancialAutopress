-- ---------------------------------------------------------------------------
-- story_yield: how good a story each fired event actually turned out to be.
--
-- This is the feedback loop. The scorer guesses newsworthiness BEFORE the
-- survey; this table records what the survey then revealed, so the guess can
-- be corrected over time.
--
-- Note what it is NOT: a measure of reader demand. Our respondents are market
-- participants, not our audience, so dispersion and cohort gap say "there was
-- a real disagreement here", not "people wanted to read this".
-- ---------------------------------------------------------------------------
create table if not exists story_yield (
  id              bigserial primary key,
  event_id        uuid references events(id) on delete cascade,
  survey_id       text,
  computed_at     timestamptz not null default now(),

  -- The three measured signals, each 0..1.
  dispersion      numeric,          -- median distance-from-unanimous across substantive questions
  cohort_gap      numeric,          -- largest defensible between-cohort spread
  engagement      numeric,          -- completion, penalised by screen-out

  -- The composite, 0..1. Null terms are renormalised away, so a run without
  -- crosstabs still produces a usable (if blunter) number.
  yield           numeric not null,
  terms_present   text[] not null default '{}',

  -- Raw counts, kept so a weighting change can be recomputed without paying
  -- Flashpoint again.
  entrants        int,
  completes       int,
  screened_out    int,
  questions_used  int,

  -- An exploration event is an UNBIASED sample: it fired despite scoring below
  -- the cut. Without these the learner only ever sees events its own threshold
  -- already approved, and can never discover that a suppressed topic was good.
  is_exploration  boolean not null default false,
  is_simulated    boolean not null default false,
  notes           text
);

create index if not exists story_yield_event_idx on story_yield (event_id);
create index if not exists story_yield_computed_idx on story_yield (computed_at desc);

-- Marks events that fired through the exploration slot rather than on merit.
alter table events add column if not exists is_exploration boolean not null default false;

create index if not exists events_exploration_idx on events (is_exploration, created_at desc);

alter table story_yield enable row level security;

-- Deny by default, like every other table here: the service key bypasses RLS,
-- and nothing else has any business reading it.
