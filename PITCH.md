# Pitch plan — Financial Autopress

4 min 30 s target, so a 5-minute cap has slack and a 3-minute cap can be hit by
cutting the two slides marked **[CUT FIRST]**.

Six slides, one live demo. The demo sits in the middle, not at the end — if the
clock runs out you want it already spent, not pending.

---

## The one-sentence version

> A market event fires, an AI agent pays for a real survey with its own money,
> and a newspaper publishes the statistics — with no human in the loop, for
> about a dollar fifty a story.

Say this at the top. Everything after it is evidence.

---

## Timing

| Time | Slide | Who |
| --- | --- | --- |
| 0:00–0:35 | 1. Hook | A |
| 0:35–1:05 | 2. The gap | A |
| 1:05–1:35 | 3. The loop (architecture) | B |
| 1:35–3:05 | **LIVE DEMO** | B |
| 3:05–3:40 | 4. The hard part (the learner) | C |
| 3:40–4:10 | 5. Scale | C |
| 4:10–4:30 | 6. Close | A |

Three speakers is a nice-to-have. One speaker is fine; do not hand off inside
the demo.

---

## Slide 1 — Hook (0:35)

Open on the live newspaper, already on screen.

> Two of these stories were commissioned, researched, surveyed, written and
> published without anyone touching a keyboard. The system decided they were
> worth reporting, paid for the research itself, and ran the statistics.

Then the number:

> A year of this newspaper — 143 stories — costs **$217**.

That lands harder than any market-size slide. Hold for a beat.

---

## Slide 2 — The gap (0:30)

Three facts, in this order. The first two set up the third.

1. **Survey-backed reporting is priced out of existence.** A custom research
   study runs **$25,000–$65,000** and takes **6–7 weeks** on average. No
   newsroom commissions one for a Tuesday selloff.
2. **So the data arrives too late to be news.** The University of Michigan
   consumer sentiment survey — the benchmark — is about **1,000 interviews a
   month**, and the public data sits under a **28-day embargo**.
3. **And newsrooms are shrinking out from under it.** Newspaper employment fell
   **8% last year**, more than **7,500 jobs**; roughly **80% of newspaper jobs
   are gone since 2005**. **47 million Americans** live in a county with one
   local news source or none.

The line that connects them:

> So the question is not whether survey-backed journalism is good. Everyone
> agrees it's good. It's that nobody can afford to do it at the speed news
> happens. We got it to $1.52 and twelve minutes.

---

## Slide 3 — The loop (0:30)

One diagram, five boxes, no prose on the slide:

```
hourly poll → score + suppress → Claude writes a research brief
    → Flashpoint fields the survey (paid in USDC over x402)
    → results → Claude writes the article → published
```

Say only the two things a judge can't infer from the diagram:

- **Nothing in that chain is a human.** The agent holds a wallet and spends its
  own money. Payment is x402 over EIP-3009 on Base — signed per call, settled
  on-chain only after the tool call succeeds, so a failed call is never charged.
- **The interesting part is box two.** Which is where the demo goes.

---

## LIVE DEMO (1:30) — the single most important 90 seconds

### Read this first: you cannot run the whole loop live

`MIN_WAIT_MINUTES` is 10, and real recipients need time to answer. A full
commission-to-publish cycle is **12+ minutes minimum**. Do not attempt it and do
not stand there watching a spinner.

**Demo the trigger live. Show a finished story that already ran.** And say the
splice out loud — "this one I fired an hour ago" — because a judge who spots an
unacknowledged cut stops believing the rest.

### The run, in order

1. **`/newsroom`** — the event table. Every row is a real scored candidate with
   its score and status.
2. **Fire a trigger.** Hit the simulate button on stage. ~2 seconds.
   Say: *"That went through the genuine scoring path, not a mock — same
   function the hourly poller calls."* This is true and it is the thing judges
   usually assume is faked.
3. **Open the score breakdown.** This is your best 20 seconds. The score
   decomposes into named terms:
   - `magnitude` — the move, in sigmas, normalised per asset class
   - `salience` — how much the topic matters
   - `novelty` — halves per consecutive day, because *day four of a selloff is
     not news*
   - `opinionGap` — rises the longer since we last surveyed this name, so the
     system surveys where it has the least data, not only where price moved most
   - `direction` — drops out-poll rallies

   Say: *"That's an editor's judgment written as a pure function. Which is why
   we can backtest it."*
4. **Open a published article** — the Fed one. Scroll to the charts, then to
   the paragraph headed *"The comparison we cannot make."*

   This is your credibility moment. Read one line of it aloud:

   > *"Any claim that younger personas are more bullish, or older ones more
   > cautious, would be invented."*

   Then: *"The survey was designed to compare age cohorts. The results came
   back without the crosstab. So the article says it can't make the comparison,
   instead of making it up. We made the writer declare what it couldn't support."*

5. **One sentence on synthetic panels, unprompted.** Do not let a judge raise
   this first.

   > *"The Fed panel is 47 AI personas, and every chart on that page says so.
   > The Nvidia story is three real humans. Same pipeline. The honesty label is
   > generated from which panel actually answered — it isn't a disclaimer we
   > typed once."*

   Why this wins rather than loses: the 2026 validation literature is genuinely
   split — synthetic respondents track real averages but show **materially less
   variance**, and roughly **half of regression coefficients deviate
   significantly**. A team that labels its panel and ships the caveat in the
   copy is a team that read that literature. Say so.

### Pre-flight, the day before — not the morning of

- [ ] **Sign into `/analytics` and leave the session open.** It is gated and a
      login prompt on stage costs 20 seconds and your composure.
- [ ] **Wake Supabase.** Free projects pause after ~1 week idle and it fails
      silently. Hit the app the day before *and* an hour before.
- [ ] Tabs pre-opened, in order: `/newspaper` · `/newsroom` · the Fed article ·
      `/analytics`. Browser zoom at 125%, dark mode off.
- [ ] Set `TRIGGER_DAILY_CAP=1` and `TRIGGER_CONCURRENCY_CAP=1` so a stray
      trigger can't spend money mid-pitch.
- [ ] Check the wallet has USDC, in case you want to field one live.
- [ ] **A screen recording of the demo on the desktop.** Conference wifi.
- [ ] Rehearse the trigger click three times. It's the only live action.

---

## Slide 4 — The hard part (0:35) [CUT FIRST if under 4 min]

One technical idea, chosen because it is the thing a judge won't have seen in
the other twenty demos. Do not try to explain two.

**The scorer guesses newsworthiness from price before anyone has been asked
anything. The learner grades it afterwards.**

Every survey comes back with a *story yield* — a composite of how far the
answers were from unanimous, the widest defensible cohort gap, and completion.
No extra instrument, no extra spend: it is computed from results we already paid
for.

Then the sentence to land:

> **The learner can only see events its own threshold already approved. The
> training set is censored by the exact rule the learner exists to improve.**

So the system spends one survey a week, deliberately, on an event that scored
*below* the cut — the only unbiased observation it can get. Those are weighted
2.5×.

If you have ten more seconds, add the guard rail:

> Learned salience is shrunk — symbol toward sector, sector toward asset class
> — and capped at ±10 points. Without the cap the loop eats itself: raising
> Nvidia's salience makes Nvidia fire more, which produces more Nvidia data,
> which raises it further.

**Proof on the slide, not claims:** 131 passing tests, and a Monte Carlo
backtest that tunes the threshold without a single API call.

---

## Slide 5 — Scale (0:30)

Four numbers, each one a different axis. This is the slide judges score
"scalability" on, so make every number an architectural claim, not a hope.

1. **Respondents are free.** Flashpoint charges per survey, not per recipient —
   **3 recipients and 300 cost exactly the same**. A 100× bigger panel is a
   config change, not a budget.
2. **Workers are free to add.** `claim_next_event()` is an atomic
   claim — two workers can never take the same event. Horizontal scale needs no
   coordinator, no queue, no lock service.
3. **Coverage is a database row.** 45 symbols today. The scorer is a pure
   function of plain objects, so a new ticker is a row in the watchlist.
   Only a new *asset class* is code — and there are already five, including
   prediction markets scored on log-odds.
4. **More input does not mean more noise.** Over a simulated trading year the
   system screened **11,250 candidates and published 143** — it rejects
   **98.7%** of what it sees. Cooldowns per symbol, per sector and per asset
   class mean NVDA −6%, AMD −5% and SOXX −4% on one afternoon is *one* story,
   not three.

Point 4 is the one to spend your breath on. Anyone can scale throughput;
scaling *editorial restraint* is the hard part and the suppression ladder is a
real answer to it.

---

## Slide 6 — Close (0:20)

> There are 138 million agent payments on x402 as of this quarter. Analysts who
> screened them think **under 8%** represent genuine economic activity — the
> average transaction is a fraction of a cent, mostly agents paying themselves.
>
> Ours is $1.52, to a real vendor, for real work, and a newspaper comes out the
> other end.

Close on the newspaper, not on a slide.

---

## Numbers, graded by how hard you can lean on them

Use the top block freely. Attribute the middle block out loud. Avoid the bottom.

### Ours — measured, reproducible on demand

| Number | Where it comes from |
| --- | --- |
| **$1.52** per published story | `README.md` cost table |
| **$217** for 143 stories | 143 × $1.52 |
| **2.9 stories/week** at threshold 65 | `npm run backtest` |
| **11,250 screened → 143 published (98.7% rejected)** | `npm run backtest` |
| **65.5% rejected on min-move, 33.2% below threshold** | `npm run backtest` |
| **131 passing tests, 13 files** | `npm test` |
| **45 symbols**, 5 asset classes | watchlist |
| **12 min** event → published | `MIN_WAIT_MINUTES` + write time |
| **±10 pt** drift cap, **2.5×** exploration weight, **45-day** half-life | `lib/learning/salience.ts` |
| 3 vs 300 recipients, same price | Flashpoint per-survey pricing |

Re-run `npm run backtest` and `npm test` the morning of, so every number on
your slides is from today.

### External — cite the source in the same breath

| Number | Source | Watch out |
| --- | --- | --- |
| Custom study **$25k–$65k**, agencies **$100k+** | vendor pricing guides | Vendor blogs; say "industry guides put it at" |
| **6–7 weeks** average turnaround | MarketResearch.com via aggregators | Range is 2–12 weeks |
| Michigan: **~1,000 interviews/month**, **28-day** public embargo | UMich SCA survey docs | Solid, primary |
| Newspaper employment **−8%**, **7,500+ jobs**, **~80% since 2005** | Medill State of Local News 2026 | Solid, primary |
| **238** news-desert counties, **47M** Americans affected | Medill 2026 | Solid, primary |
| **138M** x402 payments, **0.6–7.5%** genuine (TRM Labs) | Chainalysis / TRM via secondary | Secondary reporting — say "reported" |
| Synthetic panels: less variance, **~48%** of coefficients deviate | 2026 validation roundups | Say "the validation studies are split" |

### Do not use

- **"$140B market research industry."** It's a 2024 figure for the broadest
  definition, widely miscited as a 2026 forecast, and the services-only segment
  is ~$97B. A judge who knows the sector will catch it and you'll spend your Q&A
  defending a number you didn't need.
- Anything off `/analytics` as a measurement of real readers. **487 respondents,
  437 of them modelled.** The page says so; make sure you do too.
- The five **SELECTED STORIES** on the front page. They're illustrative samples,
  not pipeline output. If a judge clicks one, say so immediately and without
  flinching — the page already labels them.

---

## Q&A — the five you will actually get

**"Aren't the synthetic respondents just the model talking to itself?"**
For the Fed panel, partly, and the article says so in its first paragraph. The
pipeline is panel-agnostic: the Nvidia story ran the same path with three real
humans. What we built is the loop, the editorial gate and the honesty rail —
panel quality is Flashpoint's side of the boundary, and it's the side that
improves fastest.

**"Why does an AI newspaper need crypto?"**
It doesn't need crypto; it needs to buy something without a human. There is no
corporate card an agent can hold. x402 settles per call, after success, with no
account, no invoice and no approval step — $1.52 at a time. A $1.52 purchase
can't carry a human approval and still be worth making.

**"What stops it publishing nonsense at 3am?"**
Nine suppression rules in order, cheapest first, and the first hit is recorded —
`suppressed_by` always says exactly why nothing fired. Market hours, a move
floor, a tier floor, the threshold, three cooldowns, a daily cap and a
concurrency cap. 98.7% of candidates die there.

**"What's the business?"**
Two buyers, and the price ladder is the research question we pointed at
ourselves: brokerages and fintechs who want sentiment on their own tickers, and
IR teams who want to know how holders read an event. At $1.52 marginal cost,
per-ticker coverage is a product, not a project.

**"How is this different from an LLM writing a market summary?"**
An LLM summary has no new information in it. Ours commissions primary research
that did not exist before the event, and the article is written from the answers
— which is also why it can tell you what it *can't* conclude.

---

## Two things to fix before you pitch, if there's time

- **Four uncommitted files.** Vercel only builds from `main`, so what's on
  screen is `a5e0b4d`, not your working tree. Either commit and redeploy, or
  check that the diff in `app/layout.tsx`, `components/Newspaper.tsx`,
  `lib/newsroom/brief.ts` and `lib/newsroom/prompt.ts` isn't something you were
  counting on showing.
- **Only two live articles.** A third — ideally a different asset class, a
  commodity or the prediction market — would make the loop look routine rather
  than demonstrated once. It costs $1.52 and about fifteen minutes. Worth doing
  the night before.
