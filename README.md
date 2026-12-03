# Financial Autopress

**An autonomous financial newspaper. A market event fires, an AI agent pays for
original survey research with its own wallet, and the paper publishes the
statistics — with no human anywhere in the loop.**

[**Read the paper →**](https://bellwether-newspaper.vercel.app)

Survey-backed journalism is priced out of existence. A custom research study
runs $25,000–$65,000 and takes six or seven weeks, so no newsroom commissions
one for a Tuesday selloff. The benchmark consumer-sentiment survey is about a
thousand interviews a month, published under a four-week embargo. By the time
anyone knows what investors thought, it isn't news.

Financial Autopress does the same thing for **$1.52 a story and about twelve
minutes**. A simulated trading year — 143 published stories — costs **$217**.

It works because every editorial judgment in the chain is code. The system
decides what is newsworthy, writes its own research brief, buys the survey over
a machine-payable HTTP rail, waits for answers, runs the statistics, and writes
the article from the results. It also declines: over a simulated year it
screened 11,250 candidates and published 143, rejecting **98.7%** of what it
saw.

---

## Architecture

```mermaid
flowchart TB
    subgraph SRC["① Data sources"]
        direction LR
        FH["<b>Finnhub</b><br/>equity + ETF quotes<br/><i>hourly, market hours</i>"]
        PM["<b>Polymarket</b><br/>implied probabilities<br/><i>hourly</i>"]
        FR["<b>FRED</b><br/>macro levels<br/><i>nightly — context, never a trigger</i>"]
    end

    subgraph TRG["② Trigger layer &nbsp;—&nbsp; pure functions, no I/O"]
        SC["<b>scoreEvent</b> → 0–100<br/>magnitude · salience · novelty<br/>opinionGap · direction"]
        SU["<b>suppress</b> → 9 rules, first hit wins<br/>market hours · move floor · tier · threshold<br/>3 cooldowns · daily + concurrency caps"]
        SC --> SU
    end

    FH & PM & FR ==> SC

    SU -->|"held back"| CAND[("<b>candidate_events</b><br/><i>why nothing fired</i>")]
    SU ==>|"fired"| EV[("<b>events</b><br/><i>status: new</i>")]

    subgraph NR["④ Newsroom &nbsp;—&nbsp; two-phase pipeline"]
        PA["<b>Phase A · commission</b><br/>claim_next_event · atomic<br/>Claude writes the research brief"]
        PB["<b>Phase B · publish</b><br/>fetch results · parse crosstabs<br/>Claude writes the article"]
    end

    EV ==> PA

    subgraph FP["⑤ Flashpoint &nbsp;—&nbsp; MCP over Streamable HTTP"]
        TS["<b>tool_survey</b><br/>designs · publishes · emails"]
        X4["<b>x402 / EIP-3009</b><br/>USDC on Base<br/>signed per call, settled on success"]
        TS <-.->|"HTTP 402 ⇄ X-PAYMENT"| X4
    end

    PA ==>|"brief + recipients · $1.00"| TS
    TS ==>|"survey_id + live URL"| PA
    PA -.->|"≥ 10 min later, separate pass"| PB
    TS ==>|"results + crosstabs · $0.50"| PB
    PB ==> PUB["<b>/newspaper</b><br/>published article"]

    subgraph LRN["⑥ Learning loop"]
        YD["<b>storyYield</b> → 0–1<br/>cohort gap · dispersion · engagement"]
        SM["<b>SalienceModel</b><br/>hierarchical shrinkage · 45-day half-life<br/>±10 drift cap · exploration slot 2.5×"]
        YD --> SM
    end

    PB ==>|"captureYield"| YD
    SM ==>|"salienceAdjustment"| SC

    classDef src fill:#1e3a5f,stroke:#4a90d9,color:#fff
    classDef trg fill:#1f4037,stroke:#4caf93,color:#fff
    classDef nrc fill:#4a2f1a,stroke:#d98c4a,color:#fff
    classDef fpc fill:#3d2449,stroke:#a86fc4,color:#fff
    classDef lrc fill:#4a3f1a,stroke:#d9c04a,color:#fff
    classDef dbc fill:#2b2b2b,stroke:#888,color:#fff
    class FH,PM,FR src
    class SC,SU trg
    class PA,PB,PUB nrc
    class TS,X4 fpc
    class YD,SM lrc
    class CAND,EV dbc
```

The loop in one line:

```
poll → score → suppress → brief → pay → survey → results → article → yield → back into the score
```

---

## How it works

### ① Data sources

Three feeds, chosen because each answers a different question.

| Source | Cadence | What it supplies | Why |
| --- | --- | --- | --- |
| **Finnhub** | hourly, market hours | equity and ETF quotes with percent change | the only feed that says *something just happened* |
| **Polymarket** | hourly | binary market prices | the sole macro/political signal that arrives as a **number** rather than text needing interpretation |
| **FRED** | nightly | authoritative macro levels — Fed funds, CPI, unemployment, crude, VIX, 10-year | publishes at most daily and with a lag, so it is context, never a trigger |

Polymarket gives only the *current* probability, so the move is diffed against
our own last stored observation. Probabilities are also bounded, which makes
percentage points the wrong unit: 50% → 54% is trivial, 2% → 6% is a tripling of
implied odds but only four points. Those are scored on the **log-odds shift**,
which is scale-free and needs no sigma.

### ② The trigger layer

The core design decision: **scoring and suppression are pure functions of plain
objects.** No database handle, no clock, no network. Everything stateful is
gathered up front into a `TriggerContext` and passed in.

That is what makes the rest possible — the Monte Carlo backtest runs without a
single API call, the unit tests are trivial, and the manual trigger used in
demos runs the *genuine* path rather than a parallel fake.

**`scoreEvent` → 0–100.** Newsworthiness decomposes into five named terms:

| Term | Max | What it encodes |
| --- | --- | --- |
| `magnitude` | 40 | the move in sigmas, normalised per asset class |
| `salience` | 25 | how much the topic matters, by tier — plus the learned correction |
| `novelty` | 20 | halves per consecutive day of movement, because day four of a selloff is not news |
| `opinionGap` | 10 | rises the longer since we last surveyed this name, so the system surveys where it has the **least data**, not only where price moved most |
| `direction` | 5 | drops out-poll rallies; zero for prediction markets, where neither direction is inherently the story |

Each asset class gets its own magnitude curve. A 2-sigma index move matters more
than a 2-sigma single stock, so the index gate opens earlier. VIX vol-of-vol
makes sigma meaningless, so volatility scores the raw move. Commodities take
whichever of the daily or weekly framing is more newsworthy, because oil stories
are often cumulative.

**`suppress` → nine rules, cheapest and most structural first.** The first hit
wins and is written to `candidate_events.suppressed_by`, so the table always
says exactly why nothing fired.

1. **Market hours** — never survey at 3am, never read a gap-open as an intraday move
2. **Move floor** — a low-vol name can clear a sigma gate on a trivial move
3. **Tier floor** — illiquid tail names never carry a story alone *(also the ethics rule: we do not publish survey sentiment about thin tickers)*
4. **Score threshold** — or the exploration slot, below
5. **Symbol cooldown**, 48h — a three-day selloff must not fire three near-identical surveys
6. **Asset-class cooldown**, 24h — macro stories are broad by nature
7. **Sector dedup**, 24h — NVDA −6%, AMD −5% and SOXX −4% on one afternoon is **one** story, not three paid surveys
8. **Daily cap**
9. **Concurrency cap** — events in flight, not yet published

Rules 1–3 mean *nothing happened* and carry no information; 5–9 mean *this was
newsworthy but we held it back*, which are the interesting rows. Only fired
events, policy-suppressed events and near-misses within 15 points of the cut are
persisted — a sweep otherwise buries the diagnostic rows under ~30 saying "this
symbol didn't move."

### ③ Schedulers

Three `pg_cron` jobs, authenticated with `CRON_SECRET`:

- **poll**, hourly on weekdays during market hours — the sweep
- **pipeline**, every 15 minutes — commissions and publishes
- **nightly** — recomputes sigma, pulls FRED, prunes

Sigma is recomputed from **daily** closes only, never the hourly rows. Computing
it over intraday samples measures noise, comes out far too small, and then every
1% wobble scores as a 3-sigma event and the paper publishes constantly. Below
ten sessions of history it declines to update and keeps the seeded value.

### ④ The newsroom pipeline

Two phases, deliberately separate passes rather than one blocking call — a
request that waits an hour for humans to answer is a request that times out.

**Phase A — commission.** `claim_next_event()` is an atomic Postgres function:
two concurrent workers can never take the same event. Claude Sonnet 5.5 then
writes the **research brief** — the step that replaces a human typing the
question. It states the event and its sigma, what we want to learn (always
including what respondents would *do*, not only how they feel), the demographic
axes, and the primary comparison. It deliberately does **not** write questions;
the survey-design agent is better at that, and over-specifying wastes it.

**Phase B — publish.** Results are fetched, crosstabs parsed, and Claude writes
the article *from the answers*. The writer is required to declare what the data
cannot support — one published piece carries a section headed *"The comparison
we cannot make,"* because the survey was designed to compare age cohorts and the
results came back as whole-sample totals only. Making that explicit is cheaper
than letting a model quietly invent the split.

### ⑤ Flashpoint and the payment rail

Flashpoint is reached over **MCP Streamable HTTP**, hand-rolled rather than via
the SDK because only three things are needed — handshake, one tool call, and
payment interception on the fetch that makes the call. The SSE parser handles
keepalive comments and `data:` payloads split across consecutive lines.

Payment is **x402, the "exact" scheme over EIP-3009**, implemented directly:

```mermaid
sequenceDiagram
    participant A as Agent
    participant F as Flashpoint MCP
    participant C as Facilitator / Base

    A->>F: tool_survey(brief)
    F-->>A: HTTP 402 + payment terms
    Note over A: select eip155:8453 / "exact"<br/>sign TransferWithAuthorization<br/>nonce + validBefore
    A->>F: retry with X-PAYMENT header
    F->>F: run the tool call
    F->>C: settle on-chain, only on success
    F-->>A: survey_id + live URL
```

Signing transfers nothing. It authorizes the facilitator to pull exactly
`amount` once, before `validBefore`. The server settles on-chain **only after
the tool call succeeds**, so a failed call is never charged.

> Implementation note: `x402-fetch@1.2.0` still expects the older named-network
> enum (`"base"`) and rejects CAIP-2 ids (`"eip155:8453"`) before it ever signs.
> Signing the authorization directly with `viem` is about forty lines and leaves
> no version mismatch to trip over.

The publish gate wants a **fresh confirmation in its own turn** and will not
accept a carried-forward one — in practice four: acknowledge the missing QA
round, confirm the publish, confirm again because the end-of-turn QA round
mutates the document and invalidates the readiness check, then confirm the email
send separately. The send is therefore a bounded loop.

### ⑥ The learning loop

The scorer guesses newsworthiness from price *before anyone has been asked
anything*. This is the grade that comes back afterwards, computed from results
already paid for — no extra instrument, no extra spend.

**`storyYield` → 0–1**, from three signals:

| Signal | Weight | Measure |
| --- | --- | --- |
| `cohortGap` | 0.5 | widest share difference between two cohorts on any one answer, ignoring cells under n=8 — *the sentence the article is built on* |
| `dispersion` | 0.3 | median distance from unanimous across substantive questions |
| `engagement` | 0.2 | completion, penalised by screen-out — a hygiene check, not a quality signal |

Dispersion uses **mode share scaled against the most even split the question
allows**, not normalised Shannon entropy: the same real split scores very
differently under entropy depending on how many options were offered — a 90/10
result reads 0.47 on a two-option question and 0.20 on a five-option one. Since
we take the median across questions another agent wrote for us, a measure that
tracks question *format* rather than disagreement would make the median
meaningless. A missing term is renormalised out of the weighting rather than
scored zero: *"we could not measure the cohort gap"* must not read as *"there
was no cohort gap."*

**`SalienceModel`** turns yield history into a correction on the hand-set tier
prior, with three guards:

- **Shrinkage, not fitting.** At 2–5 events a week a regression has tens of
  observations and would mostly fit noise. Estimates are pulled symbol → sector
  → asset class → global mean, so a symbol with two surveys keeps its prior
  almost untouched. Pools are built **sibling-only by subtraction**, so each
  observation informs exactly one level and cannot compound through four
  shrinkage steps.
- **Recency weights.** A topic that split the market in March may be settled by
  June; observations decay on a 45-day half-life.
- **A drift cap of ±10 points.** Without it the loop eats itself — raising
  NVDA's salience makes NVDA fire more often, which produces more NVDA
  observations, which raises it further.

**The exploration slot** is the part that makes the learner honest. It can only
ever observe events its own threshold already approved, so the training set is
censored by the exact rule the learner exists to improve. The fix is one survey
a week fired from *below* the cut — the only unbiased observation available —
weighted 2.5×, floored so it is never wasted on noise, and capped so the spend
is bounded. With no history every adjustment is zero and the scorer behaves
exactly as the hand-set tiers say.

---

## Scale

| Axis | Property |
| --- | --- |
| **Panel size** | Flashpoint charges per survey, not per recipient — 3 recipients and 300 cost the same. A 100× panel is a config change. |
| **Workers** | `claim_next_event()` is an atomic claim. Horizontal scale needs no coordinator, queue or lock service. |
| **Coverage** | The scorer is a pure function of plain objects, so a new ticker is a row in `watchlist`. Only a new *asset class* is code — there are five. |
| **Noise** | More input does not mean more output. 11,250 candidates screened, 143 published: 65.5% died on the move floor, 33.2% below threshold. |

---

## Costs and caps

| Step | Cost |
| --- | --- |
| Research brief — Claude Sonnet 5.5 | ~$0.005 |
| Survey built, published, emailed — 2 × `tool_survey` | $1.00 |
| Each results check | $0.50 |
| Article — Claude Sonnet 5.5 | ~$0.015 |
| **Per published story** | **~$1.52** |

Flashpoint is paid in USDC from the agent wallet; Claude is billed to
`ANTHROPIC_API_KEY`. Recipients cost nothing.

Every runaway guard is env-overridable so caps can be tightened without touching
code. `lib/newsroom/config.ts`: one story per pipeline run, results checked at
most six times, never sooner than ten minutes after sending.
`lib/triggers/config.ts`: score threshold, move floors, three cooldowns, daily
and concurrency caps, and the exploration floor, rate and weekly ceiling.

---

## Repository layout

```
app/
  newspaper/         the published paper — public
  newsroom/          every event and where its story stands — admin
  analytics/         survey-backed price ladder and reach — staff
  api/
    cron/            poll, nightly            (CRON_SECRET)
    pipeline/        run, state               (admin)
    triggers/        status, simulate
    survey/          send, results, list
lib/
  triggers/          score · suppress · sigma · backtest · sources
  newsroom/          pipeline · brief · write · prompt · readiness
  flashpoint/        MCP client · x402 · surveys · auth
  learning/          yield · salience · capture · parse-results
  analytics/         audience dataset behind /analytics
supabase/migrations/ 0001 … 0005
tests/               131 tests across 13 files
scripts/             seed · backtest · poll · nightly · probes
```

### Data model

| Table | Holds |
| --- | --- |
| `watchlist` | symbols, asset class, tier, sector, seeded `sigma_20d_pct` |
| `observations` | every quote seen — the basis for sigma recompute |
| `candidate_events` | scored but not fired, with `suppressed_by` |
| `events` | fired events; `new → claimed → surveying → published` |
| `story_yield` | the grade each published survey earned |
| `bellwether_articles` | published output |
| `macro_readings` | nightly FRED levels |
| `trigger_runs` | sweep bookkeeping |

---

## Running it

**1. Environment**

```bash
git pull && cp .env.example .env.local
```

Copy it, don't rename it — `.env.example` is tracked and has to stay in the repo.

| Variable | Who fills it |
| --- | --- |
| `ANTHROPIC_API_KEY` | everyone, with their **own** key from [console.anthropic.com](https://console.anthropic.com) |
| `WALLET_PRIVATE_KEY` | only whoever runs the paying pipeline — leave empty otherwise |

Everything else is pre-filled.

**2. Database**

Apply the migrations in order in the Supabase SQL editor: `0001_triggers.sql`
through `0005_story_yield.sql`. Then seed and tune:

```bash
npm run seed && npm run backtest
```

**3. Run**

```bash
npm install && npm run dev
```

**4. Schedule**

Once deployed, substitute your app URL and `CRON_SECRET` into
`supabase/cron.sql` and run it once in the SQL editor.

### Scripts

| Command | Does |
| --- | --- |
| `npm test` | 131 unit tests, no network |
| `npm run backtest` | Monte Carlo threshold tuning — no API calls |
| `npm run poll` | one sweep; `-- --force` bypasses market hours |
| `npm run nightly` | sigma recompute, FRED pull, prune |
| `npm run story` | end-to-end synthetic story |
| `npm run yield` | yield report across published surveys |

### Access

Admins sign in; the newspaper is public. Rationale in [`PLAN-AUTH.md`](PLAN-AUTH.md).

| Route | Who |
| --- | --- |
| `/`, `/newspaper` | public |
| `/sign-in`, `/sign-up` | public, invite-only sign-up |
| `/admin`, `/admin/surveys`, `/admin/team`, `/newsroom` | admins |
| `/analytics` | staff |

Clerk is optional. With no `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` /
`CLERK_SECRET_KEY`, the newspaper serves normally and admin routes report that
admin auth is unavailable instead of erroring. The money endpoints stay closed
either way — they need `CRON_SECRET` or an admin session.

---

## Three things that will bite you

**Sigma seeds are real inputs, not placeholders.** The nightly recompute needs
~10 sessions of daily closes, so over a short run the hand-seeded
`sigma_20d_pct` values in `scripts/seed-watchlist.ts` are what the scorer
actually runs on.

**Supabase pauses Free projects after ~1 week idle**, which kills a deployment
silently. The hourly poll is itself enough activity to prevent it. If you switch
it off, restore and smoke-test a day ahead.

**The publish gate asks more than once.** If a survey shows "not sent" in the
newsroom, **Resume send** answers the gate again for $0.50 rather than
rebuilding for $1.00.

---

## On synthetic panels

The pipeline is panel-agnostic, and the paper carries both kinds. The December
rate-decision story ran on 47 AI personas; the Nvidia story ran on three real
respondents. Same code path.

Where a panel is synthetic, **every chart and the opening paragraph say so** —
generated from which panel actually answered, not a disclaimer typed once. The
2026 validation literature is genuinely split on synthetic respondents: they
track real averages but show materially less variance, and a substantial share
of regression coefficients deviate significantly from human samples. They are
reasonable for directional reads and unreasonable for anything high-stakes.
Labelling which is which is part of the product, not a footnote to it.

The `/analytics` page is explicit by the same rule: 487 respondents, 50 from the
Flashpoint panel and 437 modelled on the same shape. It is a model of reader
economics, not a measurement of real readers.

---

## Stack

Next.js 15 · React 19 · TypeScript · Supabase Postgres with `pg_cron` ·
Clerk · Anthropic Claude Sonnet 5.5 · Flashpoint MCP · x402 / EIP-3009 USDC on
Base · viem · Vitest · Vercel
