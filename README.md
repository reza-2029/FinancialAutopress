# FlashpointHack

An autonomous financial newspaper. Market events trigger AI agents to survey
investors through Flashpoint.AI's MCP, run the statistics, and publish
research-backed articles.

## Setup

**1. Pull and copy the env template**

```bash
git pull && cp .env.example .env.local
```

Copy it, don't rename it — `.env.example` is tracked and has to stay in the repo.

**2. Fill in your keys in `.env.local`**

Everything else is already filled in for you.

| Variable | Who fills it |
| --- | --- |
| `ANTHROPIC_API_KEY` | Everyone, with their **own** key from [console.anthropic.com](https://console.anthropic.com) |
| `WALLET_PRIVATE_KEY` | Only whoever runs the paying pipeline — leave it empty otherwise |

**3. Run it**

```bash
npm install && npm run dev
```

---

## How it runs

Nothing is written by hand. The loop is:

```
hourly quote poll  ->  scoring + suppression  ->  events row (status: new)
                                                      |
                            Claude writes the research brief  (assignment desk)
                                                      |
                       Flashpoint designs, publishes and emails the survey
                                                      |
                                        ... recipients answer ...
                                                      |
                              results fetched  ->  Claude writes the article
                                                      |
                                      published to /newspaper, stored in Supabase
```

Two tabs: **Newsroom** (`/newsroom`) shows every event and where its story stands,
with buttons to fire a test trigger and run the pipeline on demand. **The newspaper**
(`/newspaper`) is the published output.

### Setup

1. Apply the migrations in order, pasting each into the Supabase SQL editor:
   `0001_triggers.sql`, `0002_manual_surveys.sql`, `0003_bellwether_articles.sql`,
   `0004_autonomous_pipeline.sql`.
2. Seed the watchlist and tune the score threshold:

```bash
npm run seed && npm run backtest
```

3. Start the app:

```bash
npm run dev
```

4. Once deployed, schedule the jobs: edit `supabase/cron.sql` to substitute your app
   URL and `CRON_SECRET`, then run it once in the SQL editor.

### Admin access

Only admins sign in; the newspaper is public. Plan and rationale: `PLAN-AUTH.md`.

1. Create a [Clerk](https://clerk.com) app, enable email + password, and put
   `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY` in `.env.local` and Vercel.
2. `ADMIN_EMAILS` lists the owners (first: `siradukunda29@amherst.edu`). Sign up once as an
   owner, then set Clerk's sign-up mode to **Restricted** so only invitees can register.
3. Owners invite further admins from `/admin/team`. `/admin` and `/newsroom` are admin-only,
   as are all the endpoints that spend money. The scheduled jobs keep using `CRON_SECRET`.

### Routes and endpoints

| Route | Who can reach it |
| --- | --- |
| `/` and `/newspaper` | Public — the newspaper front: live articles, then sample stories |
| `/sign-in`, `/sign-up` | Public, invite-only sign-up |
| `/admin`, `/admin/surveys`, `/admin/team`, `/newsroom` | Admins only |

Trigger-layer endpoints:

- `GET /api/triggers/status` — last poll, recent candidates, fired events
- `POST /api/triggers/simulate` — inject an event through the real scoring path
- `POST /api/cron/poll` — hourly tick (requires `CRON_SECRET`)
- `POST /api/cron/nightly` — sigma recompute, FRED pull, prune

Clerk is **optional**. With no `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` /
`CLERK_SECRET_KEY` set, the newspaper serves normally and the admin routes say
admin auth is unavailable instead of erroring. Add both keys to turn sign-in and
the admin panel on. The money endpoints stay closed either way — they need
`CRON_SECRET` or an admin session.

### What a story costs

| Step | Cost |
| --- | --- |
| Research brief (Claude Sonnet) | ~$0.005 |
| Survey built, published, emailed (2 x `tool_survey`) | $1.00 |
| Each results check | $0.50 |
| Article (Claude Sonnet) | ~$0.015 |
| **Per published story** | **~$1.52** |

Flashpoint is paid in USDC from the agent wallet; Claude is billed to
`ANTHROPIC_API_KEY`. Recipients never cost anything, so 3 addresses and 300 are
the same price. The caps that stop this running away live in
`lib/newsroom/config.ts`: one story per pipeline run, results checked at most 6
times, and never sooner than 10 minutes after sending.

### Three things that will bite you

**Sigma seeds are real inputs, not placeholders.** The nightly recompute needs ~10
sessions of daily closes, so during a hackathon the hand-seeded `sigma_20d_pct`
values in `scripts/seed-watchlist.ts` are what the scorer actually runs on. And
sigma is computed from one observation per day, never the hourly rows.

**Supabase pauses Free projects after ~1 week idle**, which kills a demo silently.
The hourly poll is itself enough activity to prevent it. If you switch it off,
restore and smoke-test the day *before* judging.

**The publish gate asks more than once.** Flashpoint wants a fresh confirmation in
its own turn and will not accept a carried-forward one, so the send is a bounded
loop (3 attempts). If a survey shows "not sent" in the newsroom, the **Resume
send** button answers the gate again for $0.50 rather than rebuilding for $1.00.

### The handoff, if you want to drive it yourself

```sql
select * from claim_next_event();
```

Atomic — two workers can never take the same event. Each row carries `kind`,
`symbol`, `percent_change`, `sigma`, `score`, a `context` blob and a
`survey_angle`. Move it along by setting `status`: `new` -> `claimed` ->
`surveying` -> `published`. The concurrency cap counts anything not yet
`published`, so a pipeline that never updates status wedges the trigger layer shut.
