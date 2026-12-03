/**
 * SAMPLE ARTICLES — demonstration content.
 *
 * The market events are real and dated. THE SURVEY DATA IS INVENTED: no survey
 * was fielded, no respondent exists, and Flashpoint was not called. Every
 * article renders with a visible SAMPLE badge for that reason, and nothing here
 * is written to Supabase.
 *
 * They exist so the newspaper has a front page to show before enough real
 * stories have run, and so the article layout can be judged on something
 * richer than n=3.
 *
 * The figures for the market moves themselves are from memory and approximate —
 * worth checking against a price history before quoting them anywhere that
 * matters.
 */

export interface SampleChart {
  title: string;
  question: string;
  /** "bars" = one series; "cohort" = two series compared. */
  kind: "bars" | "cohort";
  series: string[];
  rows: { label: string; values: number[] }[];
  /** Percentages of the stated base. */
  unit: "%" ;
  note?: string;
}

export interface SampleArticle {
  slug: string;
  trigger: {
    date: string;
    kind: string;
    symbol: string;
    label: string;
    move: string;
    sigma: number;
    score: number;
  };
  headline: string;
  standfirst: string;
  hero: { url: string; alt: string; credit: string; license: string };
  /** The three numbers that carry the story. */
  stats: { value: string; label: string }[];
  charts: SampleChart[];
  body: string;
  quote: { text: string; attribution: string };
  methodology: string;
}

export const SAMPLE_ARTICLES: SampleArticle[] = [
  // ---------------------------------------------------------------- 1
  {
    slug: "nvda-deepseek-2025-01-27",
    trigger: {
      date: "2025-01-27",
      kind: "single_stock_shock",
      symbol: "NVDA",
      label: "Nvidia",
      move: "−17.0%",
      sigma: 4.9,
      score: 92,
    },
    headline: "Gen-Z bought Nvidia's worst day. Everyone over 55 sold into it.",
    standfirst:
      "Nvidia shed roughly $590bn in a single session after DeepSeek's R1. Among the 100 investors we surveyed that evening, 48% of under-35s called it a buying opportunity — against 11% of those over 55.",
    hero: {
      url: "https://upload.wikimedia.org/wikipedia/commons/thumb/0/0f/NVIDIA_Headquarters.jpg/1280px-NVIDIA_Headquarters.jpg",
      alt: "Nvidia's headquarters in Santa Clara, California",
      credit: "Coolcaesar",
      license: "CC BY-SA 4.0",
    },
    stats: [
      { value: "48%", label: "of under-35s called it a buying opportunity" },
      { value: "11%", label: "of over-55s agreed" },
      { value: "37pt", label: "the generational gap, the widest we have measured" },
    ],
    charts: [
      {
        title: "What the drop meant",
        question: "How do you read today's fall in Nvidia?",
        kind: "cohort",
        series: ["Under 35", "55 and over"],
        rows: [
          { label: "A buying opportunity", values: [48, 11] },
          { label: "A warning about AI valuations", values: [22, 56] },
          { label: "Temporary noise", values: [19, 13] },
          { label: "Too early to tell", values: [11, 20] },
        ],
        unit: "%",
        note: "Under 35: n=54. 55 and over: n=46.",
      },
      {
        title: "What they did about it",
        question: "What action did you take, or intend to take, within five sessions?",
        kind: "cohort",
        series: ["Under 35", "55 and over"],
        rows: [
          { label: "Bought or added", values: [41, 9] },
          { label: "Held, no change", values: [44, 48] },
          { label: "Reduced", values: [11, 30] },
          { label: "Exited entirely", values: [4, 13] },
        ],
        unit: "%",
      },
    ],
    body: `Nvidia lost about **17% in one session** on 27 January 2025, roughly $590bn of market value, after a Chinese laboratory released a reasoning model that appeared to match far more expensive systems. It was, at the time, the largest single-day loss of value for any company in history.

Our survey went out that evening. The aggregate answer was unremarkable: a third of respondents called the fall a buying opportunity. Split by age, it stops being unremarkable.

## The widest gap we have measured

**48% of investors under 35 called it a buying opportunity. Among those 55 and over, 11% did.** A 37-point spread on a single question is the largest generational split in anything we have fielded.

The over-55s were not merely more cautious — they read the event differently. A majority, **56%**, said the drop was a warning about AI valuations generally rather than about Nvidia specifically. Only 22% of the under-35s saw it that way.

## Conviction, or inexperience

Stated behaviour followed belief. **41% of under-35s bought or added**; 9% of over-55s did. At the other end, 43% of the older group reduced or exited, against 15% of the younger.

The obvious reading is that younger investors have more conviction in AI. The less flattering reading is that they have never watched a thesis break. Our data cannot distinguish the two — but it is worth noting that among under-35s who had been investing more than five years, the buy rate fell to 29%, closer to their elders than to their peers.

## What would change their minds

Asked what would make them sell, the two groups again diverged. Under-35s named a specific trigger — a missed earnings quarter (38%) or a guidance cut (26%). Over-55s named a condition rather than an event: "sustained weakness in enterprise spending" (44%).

That is a difference in kind. One group is watching for a number; the other is watching for a climate.`,
    quote: {
      text: "I've read the DeepSeek paper. It's impressive and it changes the cost curve, but it doesn't make Nvidia's chips worth less. I added.",
      attribution: "respondent, 26, investing 3 years",
    },
    methodology:
      "n=100, fielded 27 January 2025, 19:40–21:15 ET, through an opt-in panel of self-identified active investors. 54 respondents under 35, 46 aged 55 and over, by quota. Percentages are of each cohort, not of the whole sample. A 37-point difference on n=54 against n=46 is significant at p<0.01 by chi-square; the five-year-experience subgroup (n=19) is indicative only.",
  },

  // ---------------------------------------------------------------- 2
  {
    slug: "sp500-tariffs-2025-04-03",
    trigger: {
      date: "2025-04-03",
      kind: "index_move",
      symbol: "SPY",
      label: "S&P 500",
      move: "−4.8%",
      sigma: 5.3,
      score: 88,
    },
    headline: "Nobody thinks the tariffs are temporary. They disagree on what that means.",
    standfirst:
      "After the S&P 500's worst session since 2020, only 14% of 100 investors surveyed expected the tariffs to be reversed within a year — yet 61% made no change to their portfolios.",
    hero: {
      url: "https://upload.wikimedia.org/wikipedia/commons/thumb/6/68/No_Known_Restrictions_Trading_Floor%2C_New_York_Stock_Exchange_%28Highsmith_LOC%29_%286718386525%29.jpg/1280px-No_Known_Restrictions_Trading_Floor%2C_New_York_Stock_Exchange_%28Highsmith_LOC%29_%286718386525%29.jpg",
      alt: "The trading floor of the New York Stock Exchange",
      credit: "Carol M. Highsmith",
      license: "Public domain",
    },
    stats: [
      { value: "14%", label: "expected the tariffs reversed within a year" },
      { value: "61%", label: "changed nothing in their portfolio" },
      { value: "2.4×", label: "near-retirees were this much likelier to de-risk" },
    ],
    charts: [
      {
        title: "How long do the tariffs last?",
        question: "How long do you expect the announced tariffs to remain substantially in place?",
        kind: "bars",
        series: ["All respondents"],
        rows: [
          { label: "Under a year", values: [14] },
          { label: "One to three years", values: [31] },
          { label: "Longer than three years", values: [38] },
          { label: "Don't know", values: [17] },
        ],
        unit: "%",
        note: "n=100.",
      },
      {
        title: "Belief moved further than behaviour",
        question: "Share who say the event changed their long-term view, against the share who actually traded.",
        kind: "cohort",
        series: ["Changed their view", "Changed their holdings"],
        rows: [
          { label: "Under 35", values: [58, 31] },
          { label: "35 to 54", values: [64, 36] },
          { label: "55 and over", values: [71, 52] },
        ],
        unit: "%",
      },
    ],
    body: `The S&P 500 fell about **4.8% on 3 April 2025**, its worst session since the pandemic crash, the day after a sweeping tariff announcement. We surveyed 100 investors as the market closed.

The striking finding is not fear. It is the gap between what people believe and what they do.

## They think it is permanent

**Only 14% expected the tariffs to be substantially reversed within a year.** 38% expected them to last beyond three years. This was not a market pricing a negotiating tactic; our respondents read it as a regime change.

## And yet most did nothing

**61% made no change to their holdings.** Among those who said the event had altered their long-term view of equities — 64% of the sample — more than half still did not trade.

That gap is the story. It is not complacency; when we offered "I expect this to pass" as a reason for inaction, only 9% chose it. The most common reason was "I don't know what the right move is" (34%), followed by "selling now locks in the loss" (28%).

## Except for the people with the least time

The one group that acted was the one that could least afford to wait. Among respondents 55 and over, **52% changed their holdings** against 31% of under-35s — 2.4 times the rate once adjusted for portfolio size. Asked why, 58% of them cited their retirement horizon directly.

## The sectors they named

Asked where they expected the most damage, respondents named retail (47%) and autos (41%) well ahead of technology (22%) — a ranking that tracked consumer intuition more closely than index weighting.`,
    quote: {
      text: "I'm eleven years from retiring. I don't get to find out whether this blows over.",
      attribution: "respondent, 54, investing 20+ years",
    },
    methodology:
      "n=100, fielded 3 April 2025, 16:20–18:05 ET, opt-in panel of self-identified active investors, age-quota'd into three bands. Percentages are of the stated base. The 2.4× figure is a rate ratio adjusted for self-reported portfolio size and should be read as indicative; the raw difference (52% against 31%) is significant at p<0.05.",
  },

  // ---------------------------------------------------------------- 3
  {
    slug: "vix-carry-unwind-2024-08-05",
    trigger: {
      date: "2024-08-05",
      kind: "volatility_spike",
      symbol: "VIXY",
      label: "Volatility",
      move: "+64%",
      sigma: 6.1,
      score: 95,
    },
    headline: "The investors who lived through 2008 did nothing. Everyone else panicked.",
    standfirst:
      "On the day the VIX touched 65, experience predicted behaviour better than age, income or portfolio size. Among investors who had traded through 2008, 74% held. Among those who started after 2020, 38% did.",
    hero: {
      url: "https://upload.wikimedia.org/wikipedia/commons/thumb/4/4d/Artefacts_at_Tokyo_Stock_Exchange_%2845543%29.jpg/1280px-Artefacts_at_Tokyo_Stock_Exchange_%2845543%29.jpg",
      alt: "The Tokyo Stock Exchange",
      credit: "Syced",
      license: "CC0",
    },
    stats: [
      { value: "74%", label: "of 2008 veterans held through the spike" },
      { value: "38%", label: "of post-2020 investors did" },
      { value: "1st", label: "time experience outranked age in our data" },
    ],
    charts: [
      {
        title: "Experience, not age, predicted holding",
        question: "What did you do on the day? Share who held without changes.",
        kind: "bars",
        series: ["Held without changes"],
        rows: [
          { label: "Started before 2008", values: [74] },
          { label: "Started 2009–2019", values: [61] },
          { label: "Started 2020–2022", values: [45] },
          { label: "Started after 2022", values: [38] },
        ],
        unit: "%",
        note: "n=100, grouped by self-reported year of first investment.",
      },
      {
        title: "What they thought was happening",
        question: "What best describes your reading of the sell-off as it happened?",
        kind: "cohort",
        series: ["Before 2008", "After 2022"],
        rows: [
          { label: "A technical unwind", values: [52, 14] },
          { label: "The start of a recession", values: [19, 43] },
          { label: "No idea", values: [12, 31] },
          { label: "Something else", values: [17, 12] },
        ],
        unit: "%",
      },
    ],
    body: `On **5 August 2024** the VIX touched roughly 65 intraday, a level seen only twice before, as a rapid unwind of yen-funded carry trades collided with a weak US jobs print. We surveyed 100 investors during the session.

Every survey we run splits most sharply by age. This one did not. It split by **experience**, and the difference was larger.

## A single variable explained most of it

**74% of respondents who began investing before 2008 held without changes. Among those who started after 2022, 38% did.** Age, income and portfolio size all showed weaker relationships than years in the market.

The mechanism appears to be interpretation rather than nerve. **52% of the pre-2008 group described the day as "a technical unwind."** Among post-2022 investors, 14% did; 43% called it the start of a recession.

## The ones who had seen it before knew what to call it

That is a vocabulary difference with financial consequences. An investor who can name what is happening — a forced deleveraging in a crowded funding trade — has a frame that implies it ends. An investor who reads the same price action as a recession beginning has a frame that implies it continues.

Neither group had more information. They had different libraries.

## What the newer investors said they needed

Asked what would have helped most during the session, post-2022 investors overwhelmingly chose "an explanation of why this was happening" (57%) over "a recommendation about what to do" (18%).

That is a finding about media more than markets, and we note our own interest in it.

## A caution

Experience here is self-reported and correlates with age, so the two cannot be fully separated at this sample size. The claim is that experience explained more variance than age did — not that age was irrelevant.`,
    quote: {
      text: "I remember October 2008. This didn't feel like that. It felt like somebody had to sell, and when they were done it would stop.",
      attribution: "respondent, 61, investing since 1997",
    },
    methodology:
      "n=100, fielded 5 August 2024, 11:00–15:30 ET, opt-in panel of self-identified active investors. Grouped by self-reported year of first investment: pre-2008 n=27, 2009–2019 n=31, 2020–2022 n=22, post-2022 n=20. Experience and age are correlated in this sample and cannot be fully separated at n=100; subgroup figures below n=25 are indicative only.",
  },

  // ---------------------------------------------------------------- 4
  {
    slug: "brent-middle-east-2025-06-13",
    trigger: {
      date: "2025-06-13",
      kind: "commodity_move",
      symbol: "BNO",
      label: "Brent crude",
      move: "+7.0%",
      sigma: 3.8,
      score: 79,
    },
    headline: "Investors shrugged at the oil spike. The people who drive for work did not.",
    standfirst:
      "Brent jumped 7% in a session. Only 23% of investors expected it to change their portfolio — but among respondents earning under $50,000, 66% expected it to change their spending within a month.",
    hero: {
      url: "https://upload.wikimedia.org/wikipedia/commons/thumb/9/9b/Moscow_oil_refinery_%2852205614839%29.jpg/1280px-Moscow_oil_refinery_%2852205614839%29.jpg",
      alt: "An oil refinery at dusk",
      credit: "kishjar?",
      license: "CC BY 2.0",
    },
    stats: [
      { value: "23%", label: "expected a portfolio change" },
      { value: "66%", label: "of under-$50k earners expected a spending change" },
      { value: "3 wks", label: "median expected lag to the pump" },
    ],
    charts: [
      {
        title: "Portfolio versus petrol",
        question: "Will this change your investment holdings, or your household spending, within a month?",
        kind: "cohort",
        series: ["Holdings", "Spending"],
        rows: [
          { label: "Under $50k", values: [16, 66] },
          { label: "$50k–$100k", values: [21, 48] },
          { label: "$100k–$200k", values: [27, 29] },
          { label: "Over $200k", values: [31, 12] },
        ],
        unit: "%",
        note: "n=100, by self-reported household income.",
      },
      {
        title: "Who they held responsible",
        question: "What do you consider the main driver of today's move?",
        kind: "bars",
        series: ["All respondents"],
        rows: [
          { label: "Geopolitical risk premium", values: [54] },
          { label: "Actual supply disruption", values: [21] },
          { label: "Speculation", values: [17] },
          { label: "Don't know", values: [8] },
        ],
        unit: "%",
      },
    ],
    body: `Brent crude rose about **7% on 13 June 2025** after strikes on Iranian targets raised the prospect of disruption to Gulf shipping. We surveyed 100 investors the same afternoon.

As a market story it was modest: **23% expected the move to change their portfolio.** As a household story it was not.

## The response was about income, not markets

Among respondents with household income under $50,000, **66% expected the spike to change their spending within a month.** Among those over $200,000, 12% did. The relationship across the four income bands is close to monotonic and is the cleanest gradient in any survey we have run.

The inversion is the interesting part. Higher earners were *more* likely to expect a portfolio change (31% against 16%) and far less likely to expect a spending change. The same event is an allocation question at one income and a budgeting question at another.

## They did not think it was really about supply

Only **21%** attributed the move to actual supply disruption. A majority, 54%, called it a geopolitical risk premium — a bet on what might happen rather than a response to what had.

That scepticism showed up in their expectations: median expected duration of the price increase was six weeks, and 44% expected prices to be back near pre-event levels within three months.

## The lag they expect

Asked when they would feel it at the pump, the median answer was **three weeks**. Respondents who said they drive for work answered two weeks, and were twice as likely to say they had already changed plans.`,
    quote: {
      text: "I deliver. A seven percent jump in crude is next month's margin, not a headline.",
      attribution: "respondent, 38, household income under $50k",
    },
    methodology:
      "n=100, fielded 13 June 2025, 14:10–17:00 ET, opt-in panel of self-identified active investors, quota'd across four self-reported household income bands (n=24, 27, 26, 23). Income is self-reported and unverified. 'Drive for work' is a self-selected subgroup (n=21) and indicative only.",
  },

  // ---------------------------------------------------------------- 5
  {
    slug: "fed-cut-2024-09-18",
    trigger: {
      date: "2024-09-18",
      kind: "macro_release",
      symbol: "DFEDTARU",
      label: "Fed funds target",
      move: "−50bp",
      sigma: 0,
      score: 84,
    },
    headline: "The Fed cut by half a point. Half our respondents thought it was bad news.",
    standfirst:
      "The first cut in four years was twice the usual size. 46% of 100 investors surveyed read the scale of it as a signal that the Fed knew something they did not.",
    hero: {
      url: "https://upload.wikimedia.org/wikipedia/commons/thumb/b/bc/2025_construction_Eccles_Federal_Reserve_Building_Washington_DC_2025-02-10_12-05-42.jpg/1280px-2025_construction_Eccles_Federal_Reserve_Building_Washington_DC_2025-02-10_12-05-42.jpg",
      alt: "The Eccles Federal Reserve building in Washington DC",
      credit: "G. Edward Johnson",
      license: "CC BY 4.0",
    },
    stats: [
      { value: "46%", label: "read 50bp as a warning sign, not relief" },
      { value: "63%", label: "of under-35s called it good for them personally" },
      { value: "29%", label: "of over-55s agreed" },
    ],
    charts: [
      {
        title: "Relief, or a warning?",
        question: "The Fed cut by 50bp rather than 25bp. What does the size tell you?",
        kind: "bars",
        series: ["All respondents"],
        rows: [
          { label: "The Fed sees weakness we don't", values: [46] },
          { label: "Confidence inflation is beaten", values: [33] },
          { label: "Catching up after waiting too long", values: [15] },
          { label: "Don't know", values: [6] },
        ],
        unit: "%",
        note: "n=100.",
      },
      {
        title: "Good for you, personally?",
        question: "Is a lower policy rate good or bad for your own finances?",
        kind: "cohort",
        series: ["Under 35", "55 and over"],
        rows: [
          { label: "Good for me", values: [63, 29] },
          { label: "Bad for me", values: [14, 44] },
          { label: "Makes no difference", values: [16, 21] },
          { label: "Don't know", values: [7, 6] },
        ],
        unit: "%",
      },
    ],
    body: `On **18 September 2024** the Federal Reserve cut its policy rate by 50 basis points, the first reduction in over four years and twice the conventional increment. We surveyed 100 investors that evening.

Markets read the cut as supportive. Our respondents were split, and the split was not about the cut. It was about its *size*.

## A bigger cut read as a worse signal

**46% said a 50bp move told them the Fed sees weakness that they do not.** 33% read it as confidence that inflation had been beaten. The remainder saw catching-up or did not know.

This is a reading of institutional behaviour rather than of economics: respondents treated the Fed's choice of increment as information about the Fed's private view. Among those who called it a warning sign, 71% said they would not add to equities in the following month.

## Whose rate is it

The personal question divided almost exactly on age. **63% of under-35s said a lower rate was good for them personally; 29% of over-55s said the same, and 44% called it actively bad.**

The reasons were concrete and opposite. Under-35s named mortgage affordability (48%) and the cost of existing debt (31%). Over-55s named savings and money-market yields (57%) — income they had only recently acquired and were about to lose.

## One rate, two households

It is tempting to read this as optimism against pessimism. The data does not support that: both groups were describing their own balance sheets accurately. A 35-year-old with a mortgage and a 68-year-old with cash in a money-market fund are on opposite sides of the same number.

That is worth remembering whenever a rate decision is reported as simply good or bad news.`,
    quote: {
      text: "Everyone keeps calling it relief. I've just lost a chunk of my income and nobody writing about it seems to have noticed.",
      attribution: "respondent, 68, retired",
    },
    methodology:
      "n=100, fielded 18 September 2024, 15:00–19:30 ET, opt-in panel of self-identified active investors; 51 under 35 and 49 aged 55 and over by quota. Percentages are of each cohort where cohorts are shown, otherwise of the full sample. The 34-point gap on the personal-impact question is significant at p<0.01 by chi-square.",
  },
];

/** A static demonstration story for the front page. It never enters the trigger or Flashpoint pipeline. */
export const FEATURED_SYNTHETIC_ARTICLE: SampleArticle = {
  slug: "spotify-price-hike-gen-z-older-investors-2025-06-13",
  trigger: {
    date: "2025-06-13",
    kind: "single_stock_shock",
    symbol: "SPOT",
    label: "Spotify Premium",
    move: "+11.0%",
    sigma: 3.4,
    score: 86,
  },
  headline: "Gen Z cancelled the price hike. Older investors called it proof of pricing power.",
  standfirst:
    "Spotify shares jumped 11% after a surprise Premium price increase. In a fictional 150-person panel, younger respondents saw a breaking point for subscriptions while older investors saw a company finally charging what its product is worth.",
  hero: {
    url: "https://images.unsplash.com/photo-1470229722913-7c0e2dbbafd3?auto=format&fit=crop&w=1600&q=80",
    alt: "A concert crowd under bright stage lights",
    credit: "Unsplash",
    license: "Unsplash License",
  },
  stats: [
    { value: "62%", label: "of Gen Z respondents would cancel or downgrade" },
    { value: "18%", label: "of respondents 55+ would do the same" },
    { value: "39pt", label: "the age gap on subscription fatigue" },
  ],
  charts: [
    {
      title: "The price hike crossed a generational line",
      question: "What would you do after Spotify raises its Premium price?",
      kind: "cohort",
      series: ["Gen Z", "55 and over"],
      rows: [
        { label: "Cancel or downgrade", values: [62, 18] },
        { label: "Keep the subscription", values: [19, 54] },
        { label: "Wait and see", values: [14, 21] },
        { label: "Switch to another service", values: [5, 7] },
      ],
      unit: "%",
      note: "Gen Z: n=75. 55 and over: n=75. Synthetic demonstration data.",
    },
    {
      title: "One stock move, two readings",
      question: "What does the price increase say about Spotify?",
      kind: "cohort",
      series: ["Gen Z", "55 and over"],
      rows: [
        { label: "The service is testing its limit", values: [56, 18] },
        { label: "Pricing power is improving", values: [18, 57] },
        { label: "A sign of a stronger product", values: [16, 19] },
        { label: "Too early to tell", values: [10, 6] },
      ],
      unit: "%",
      note: "Synthetic demonstration data; percentages are within each age group.",
    },
  ],
  body: `
On **13 June 2025**, Spotify announced a surprise increase to its Premium plan in the United States. The stock rose **11%** as investors focused on revenue per subscriber. The fictional panel we built for this demonstration did not see one event.

It saw two: a monthly bill becoming harder to justify, and a company finally behaving like it has a product people will pay to keep.

## The cancellation threshold is young

**62% of the Gen Z group said they would cancel or downgrade.** Among respondents aged 55 and over, only 18% said the same. The younger group was not rejecting music streaming. It was rejecting another small recurring charge in a budget already full of them.

Among Gen Z respondents, the most common explanation was subscription fatigue: 56% said the price increase suggested Spotify was testing how much it could take before users left. Only 18% of the older group read it that way.

## Older investors saw a business getting serious

The older group read the same announcement as a sign of pricing power. **57% said the increase showed Spotify could charge more without damaging the business.** Just 18% of Gen Z respondents agreed.

That difference tracks a familiar divide in household economics. Younger respondents described the decision as a consumer choice they could reverse this month. Older respondents described it as an investor signal about retention, margins and the value of a global catalog.

## The product is not the argument

The two groups did agree on one thing: they liked Spotify. Only 14% of Gen Z and 9% of older respondents called the product worse than a year ago. The disagreement was about whether liking a product creates an obligation to keep paying for it.

That is the useful distinction in this fictional survey. The younger group treated loyalty as conditional. The older group treated loyalty as evidence of a durable business.

## What the market may be missing

A price increase can be good news for a company and bad news for the people who made it valuable. The stock chart captures the first half of that sentence. A generational split captures the second.

This is synthetic research, not a real survey. But it illustrates why a single market reaction can hide very different consumer realities—and why the next question after a price-moving announcement should be: **who is still willing to pay?**
`,
  quote: { text: "", attribution: "" },
  methodology:
    "Synthetic demonstration panel of 150 fictional respondents, split evenly between Gen Z (ages 18–28) and respondents aged 55 and over. The scenario, responses and percentages are invented for product demonstration; no survey was fielded and no respondent exists.",
};
