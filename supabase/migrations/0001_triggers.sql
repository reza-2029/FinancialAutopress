-- Bellwether trigger layer
-- Run in the Supabase SQL editor, or: supabase db push

-- ---------------------------------------------------------------------------
-- watchlist: what we watch, and how volatile it normally is
-- ---------------------------------------------------------------------------
create table if not exists watchlist (
  symbol          text primary key,
  name            text not null,
  sector          text,
  asset_class     text not null default 'equity',   -- equity | index | volatility | commodity
  tier            int  not null default 2,          -- 1 = mega-cap retail attention, 2 = large cap, 3 = tail
  sigma_20d_pct   numeric not null default 2.0,     -- typical ABSOLUTE daily move, in percent
  active          boolean not null default true,
  created_at      timestamptz not null default now()
);

comment on column watchlist.sigma_20d_pct is
  'Typical absolute daily move in percent. Recomputed nightly from ONE observation '
  'per symbol per day. Computing it from intraday rows understates it badly and makes '
  'every wobble look newsworthy.';

-- ---------------------------------------------------------------------------
-- observations: raw quote cache. Feeds the nightly sigma recompute.
-- ~280 rows/day at hourly polling. Storage is a non-issue.
-- ---------------------------------------------------------------------------
create table if not exists observations (
  id              bigserial primary key,
  symbol          text not null references watchlist(symbol) on delete cascade,
  ts              timestamptz not null default now(),
  price           numeric not null,
  percent_change  numeric not null,                 -- vs previous close (Finnhub `dp`)
  prev_close      numeric,
  source          text not null default 'finnhub'
);

create index if not exists observations_symbol_ts_idx on observations (symbol, ts desc);

-- ---------------------------------------------------------------------------
-- candidate_events: EVERY candidate, fired or not. The debugging surface.
-- ---------------------------------------------------------------------------
create table if not exists candidate_events (
  id              bigserial primary key,
  symbol          text not null,
  ts              timestamptz not null default now(),
  kind            text not null,
  score           numeric not null,
  components      jsonb not null,                   -- magnitude/salience/novelty/opinionGap/direction
  percent_change  numeric,
  sigma           numeric,
  fired           boolean not null default false,
  suppressed_by   text,                             -- cooldown | class_cooldown | sector_dedup | daily_cap | concurrency | market_hours | min_move | tier_floor | below_threshold
  is_simulated    boolean not null default false
);

create index if not exists candidate_events_ts_idx on candidate_events (ts desc);

-- ---------------------------------------------------------------------------
-- events: THE HANDOFF. Trigger layer output, survey pipeline input.
-- ---------------------------------------------------------------------------
create table if not exists events (
  id              uuid primary key default gen_random_uuid(),
  created_at      timestamptz not null default now(),
  kind            text not null,                    -- single_stock_shock | index_move | volatility_spike | commodity_move | macro_release
  symbol          text,
  company_name    text,
  sector          text,
  asset_class     text,
  percent_change  numeric,
  sigma           numeric,
  direction       text,                             -- drop | spike
  score           numeric not null,
  context         jsonb not null default '{}'::jsonb,
  survey_angle    text,
  status          text not null default 'new',      -- new | claimed | surveying | published | failed
  claimed_at      timestamptz,
  published_at    timestamptz,
  is_simulated    boolean not null default false
);

create index if not exists events_status_score_idx on events (status, score desc);
create index if not exists events_symbol_created_idx on events (symbol, created_at desc);

-- ---------------------------------------------------------------------------
-- trigger_runs: poll audit. Latency, call counts, rate-limit headroom, errors.
-- ---------------------------------------------------------------------------
create table if not exists trigger_runs (
  id                    bigserial primary key,
  started_at            timestamptz not null default now(),
  finished_at           timestamptz,
  job                   text not null default 'poll',
  symbols_polled        int not null default 0,
  api_calls             int not null default 0,
  candidates            int not null default 0,
  fired                 int not null default 0,
  rate_limit_remaining  int,
  duration_ms           int,
  error                 text
);

create index if not exists trigger_runs_started_idx on trigger_runs (started_at desc);

-- ---------------------------------------------------------------------------
-- macro_readings: FRED series, pulled daily. Authoritative levels for article
-- bodies, and the prior-vs-latest comparison that scores a macro release.
-- ---------------------------------------------------------------------------
create table if not exists macro_readings (
  id              bigserial primary key,
  series_id       text not null,                    -- DFEDTARU, CPIAUCSL, ...
  observed_on     date not null,
  value           numeric not null,
  fetched_at      timestamptz not null default now(),
  unique (series_id, observed_on)
);

create index if not exists macro_readings_series_idx on macro_readings (series_id, observed_on desc);

-- ---------------------------------------------------------------------------
-- Atomic claim: the survey pipeline calls this. Two concurrent workers can
-- never claim the same event.
-- ---------------------------------------------------------------------------
create or replace function claim_next_event()
returns setof events
language sql
as $$
  update events
     set status = 'claimed', claimed_at = now()
   where id = (
     select id from events
      where status = 'new'
      order by score desc, created_at asc
      limit 1
      for update skip locked
   )
  returning *;
$$;

comment on function claim_next_event is
  'Claims the highest-scoring unclaimed event. Call from the survey pipeline: '
  'select * from claim_next_event();';

-- ---------------------------------------------------------------------------
-- Row Level Security: deny by default.
--
-- Supabase leaves RLS OFF for tables created via SQL, which means the
-- publishable (anon) key can read AND write them freely. Nothing holds that key
-- today, but the moment it lands in a NEXT_PUBLIC_ variable on the front end,
-- every row below is world-readable and world-writable to anyone who loads the
-- page.
--
-- Enabling RLS with no policies denies the publishable key everything. It has
-- ZERO effect on the secret key, which bypasses RLS by design — so the trigger
-- layer keeps working exactly as before.
-- ---------------------------------------------------------------------------
alter table watchlist        enable row level security;
alter table observations     enable row level security;
alter table candidate_events enable row level security;
alter table events           enable row level security;
alter table trigger_runs     enable row level security;
alter table macro_readings   enable row level security;

-- If the front end later needs to read published stories straight from the
-- browser, grant exactly that and nothing more:
--
--   create policy "public reads published events"
--     on events for select
--     to anon
--     using (status = 'published');
