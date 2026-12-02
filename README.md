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

The Next.js app isn't scaffolded yet. Once it is: `npm install && npm run dev`.

## Secrets

- **`.env.local` is gitignored. Never commit it, and never paste a key into the
  README or an issue.** Git history is permanent, and a private repo is not a
  secret store — every collaborator and integration can read it.
- **Never prefix a secret with `NEXT_PUBLIC_`.** That inlines it into the browser
  bundle. `NEXT_PUBLIC_WALLET_ADDRESS` is the only safe one — it's a public
  address, not a key.
- **One machine holds the wallet key.** Flashpoint charges per call in USDC, so a
  stray retry loop spends real money. Front-end and content work runs against
  saved story JSON and needs no paid calls.
- **To hand over the wallet key, use a shared password manager** — not Slack,
  Discord, email, or SMS.
- **Vercel reads none of this.** Set vars in Project Settings → Environment
  Variables, flagged Sensitive.

## Wallet

Paying wallet: `0x0c24fad98F2dC40e7750F7d24B44E2BCc26D8fea`
([BaseScan](https://basescan.org/address/0x0c24fad98F2dC40e7750F7d24B44E2BCc26D8fea))

Needs native USDC on **Base mainnet** — not Ethereum mainnet, not bridged
USDC.e. Check the balance before any demo.
