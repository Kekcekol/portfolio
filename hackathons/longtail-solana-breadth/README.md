# Solana Breadth

**Is the Solana trade broadening? A repeatable breadth and rotation read for a fixed basket of 20 Solana ecosystem tokens.**

Solana Breadth is a read-only dashboard and CLI. It pulls market data for one fixed basket from the CoinGecko API, reads a network pulse from Solana JSON-RPC, and turns both into a single snapshot: how many tokens are moving up over 7 days, how wide the move is, which market-cap buckets lead, and a Markdown memo you can paste into a weekly note.

No wallet, no signature, no transactions. No build step, no npm dependencies.

[![Node 18+](https://img.shields.io/badge/node-18%2B-3c873a?style=flat-square&logo=node.js&logoColor=white)](https://nodejs.org/)
[![0 dependencies](https://img.shields.io/badge/dependencies-0-1f6feb?style=flat-square)](package.json)
[![Track: Analytics, Data & Media](https://img.shields.io/badge/track-Analytics%2C%20Data%20%26%20Media-6e56cf?style=flat-square)](https://earn.superteam.fun/)

Repository: [Kekcekol/portfolio → hackathons/longtail-solana-breadth](https://github.com/Kekcekol/portfolio/tree/main/hackathons/longtail-solana-breadth)

## Why this exists

A SOL chart answers one question: what did SOL do. It says nothing about the other names in the ecosystem. A green SOL week can come from one large cap while most tokens fall. A flat SOL week can hide a rotation into mid and small caps.

Breadth makes participation visible. Instead of one price, you get a count: how many of the tracked tokens are positive over the same window. Median and dispersion then separate a broad bid from a narrow move.

The second problem is repeatability. A weekly note assembled from screenshots has no fixed basket, no consistent window and no source trail. This project fixes the basket, the window and the memo format, so two snapshots can be compared without re-deriving the method.

Useful for:

- researchers checking whether a Solana move is broad or concentrated;
- writers who need a sourced weekly snapshot;
- traders scanning rotation between large, mid and small caps;
- builders checking whether a move in the basket is ecosystem-wide or isolated.

## What the dashboard shows

A cold run makes one CoinGecko request and four Solana RPC calls, then renders one page:

| Block | What it answers |
|---|---|
| KPI row | SOL price and 7-day change; basket market cap and 24h volume; breadth with up/down counts; median 7d and the cap-weighted 7d figure. |
| Breadth meter | 0–100 scale with marks at 40% and 65%, plus a `Broad` / `Mixed` / `Narrow` label. |
| 7-day returns | Every tracked token sorted by 7-day change, green for positive, red for negative. |
| Solana pulse | Slot, epoch and epoch progress, TPS from recent samples, average transactions per slot, circulating SOL. |
| Market-cap buckets | Large, mid and small caps: token count and median 7-day change per bucket. The JSON and memo also carry each bucket's total market cap. |
| Movers | Top 5 and bottom 5 by 7-day change. |
| Basket table | Price, 24h, 7d and 30d change, and market cap for each token. |
| Markdown memo | The same snapshot as a `.md` brief, with `[CG]` / `[SOL]` source tags, plus copy and download buttons. |

## Quick start

Requires Node 18 or newer. There is nothing to install: no runtime dependencies, no build step, no `npm install`.

```bash
git clone https://github.com/Kekcekol/portfolio.git
cd portfolio/hackathons/longtail-solana-breadth
node server.mjs
```

Open <http://127.0.0.1:4175>. `npm start` runs the same command. The server binds to `127.0.0.1` only.

The first load waits for the CoinGecko request and the RPC calls to finish. Without a key, market data comes from the public CoinGecko API.

### CLI

The same pipeline runs headless and writes the memo to `out/`:

```bash
node cli.mjs
```

Output:

```
Breadth: <value> (<label>)
Memo: out/solana-breadth-YYYY-MM-DD.md
```

`out/` is created on demand and is gitignored. The CLI uses the same memo builder as the server, so the file has the same structure and source tags as the one served by `/api/memo`.

### HTTP surface

| Route | Returns |
|---|---|
| `GET /api/health` | `{ ok, coingecko, solana, now }`. `coingecko` is `public` or the configured plan; `solana` is `public` or `custom`. The key itself is never returned. |
| `GET /api/breadth` | The full report as JSON: `generatedAt`, `basket`, `tokens`, `summary`, `topGainers`, `laggards`, `buckets`, `pulse`, `warnings`, `memo`. |
| `GET /api/memo` | The Markdown memo, served as a download named `solana-breadth-memo.md`. |
| `GET /` | The dashboard and its static assets from `public/`. |

The API is read-only and unauthenticated; it is meant for local use on loopback. The server caches the assembled report for five minutes, and the CoinGecko client caches each upstream request for five minutes. A refresh inside that window returns the same snapshot rather than calling upstream again.

If CoinGecko returns HTTP 429, `/api/breadth` returns 429; other market-data failures return 502 with `{ "error": "..." }`. A failed Solana pulse does not fail the snapshot: the report still renders and the failure is listed under `warnings`.

### Tests

```bash
npm test
npm run check
```

`npm test` runs two `node:test` cases: the basket has 20 unique CoinGecko ids, and the memo includes the breadth label, both source tags and the CoinGecko attribution line. They use a fixed fixture and make no network calls.

`npm run check` runs `node --check` over the five source files listed in `package.json`.

### Configuration

Every variable is optional.

| Variable | Default | What it changes |
|---|---|---|
| `COINGECKO_API_KEY` | empty | CoinGecko key. Empty means no auth header and the public API. With a key, the matching header is attached: `x-cg-demo-api-key` for `demo`, `x-cg-pro-api-key` for `pro`. |
| `COINGECKO_API_PLAN` | `public` | `public` uses `https://api.coingecko.com/api/v3` for keyless use; `demo` uses the same host with a demo key; `pro` uses `https://pro-api.coingecko.com/api/v3` with a pro key. |
| `SOLANA_RPC_URL` | `https://api.mainnet-beta.solana.com` | Endpoint for the four Solana JSON-RPC calls. A dedicated RPC is more reliable under load. |
| `PORT` | `4175` | HTTP port. The server still binds to `127.0.0.1`. |

Set `COINGECKO_API_PLAN` to match the key you have; `public` is the keyless default.

The app reads variables from the process environment and does not parse `.env` itself, because a dotenv parser would add a dependency:

```bash
# bash
COINGECKO_API_KEY=your_key node server.mjs

# PowerShell
$env:COINGECKO_API_KEY="your_key"; node server.mjs

# Node 20.6 or newer
node --env-file=.env server.mjs
```

`.env` is gitignored. `.env.example` lists the names and has an empty key field.

## How CoinGecko API is used

One endpoint: `GET /coins/markets`, called once per cold snapshot with all 20 ids.

| Parameter | Value | Why |
|---|---|---|
| `vs_currency` | `usd` | All prices, volumes and market caps are USD. |
| `ids` | the 20 basket ids, comma-separated | One request instead of 20. |
| `order` | `market_cap_desc` | Stable ordering; the app re-sorts by market cap anyway. |
| `per_page` | `250` | One page covers the basket. |
| `page` | `1` | Single page. |
| `sparkline` | `false` | The app does not draw sparklines, so the payload is skipped. |
| `price_change_percentage` | `24h,7d,30d` | Populates the `_in_currency` change fields used by the dashboard. |

Fields used:

- `current_price`, `market_cap`, `total_volume` → price, cap weights and 24h volume;
- `price_change_percentage_24h_in_currency`, `price_change_percentage_7d_in_currency`, `price_change_percentage_30d_in_currency` → 24h, 7d and 30d changes (24h falls back to `price_change_percentage_24h`);
- `name`, `symbol`, `image` → the table; `market_cap_rank` is kept in the token object.

How the client behaves:

- **One request per snapshot.** `agent/coingecko.mjs` builds the id list from the basket and sends a single `/coins/markets` call.
- **Five-minute cache.** Responses are cached in memory by full URL with a five-minute TTL, process-local. A restart starts clean; nothing is written to disk.
- **Plan-aware auth.** `public` and `demo` use `api.coingecko.com`; `pro` uses `pro-api.coingecko.com`. Demo and pro keys go into different headers.
- **No secrets in output.** The key is never logged or returned. `/api/health` reports only the mode.
- **Timeouts and errors.** 18-second timeout per request. Non-2xx responses become a `CoinGeckoError` with the upstream status; the HTTP layer maps a rate-limit failure to 429 and other market-data failures to 502.
- **Lean payload.** `sparkline=false`; the app never calls tickers, community or developer endpoints.

Without a key, the public CoinGecko API applies its own rate limits. The five-minute cache cuts repeat calls; a demo or pro key is sent with the matching header, so requests count against your plan instead.

Attribution: the dashboard footer links to the CoinGecko API page, every generated memo ends with `Data by CoinGecko API`, and this README repeats it in [Attribution](#attribution) along with CoinGecko's attribution guidelines.

## How Solana is used

Four JSON-RPC methods, sent as `POST` to `SOLANA_RPC_URL`. They run in parallel with the CoinGecko request. The first three use `confirmed` commitment; the fourth takes a sample limit.

| Method | Parameters | What it adds |
|---|---|---|
| `getSlot` | `[{ "commitment": "confirmed" }]` | The slot the snapshot is anchored to. |
| `getEpochInfo` | `[{ "commitment": "confirmed" }]` | Epoch number, slot index and slots in epoch → epoch progress. |
| `getSupply` | `[{ "commitment": "confirmed" }]` | Total, circulating and non-circulating supply in lamports; the app converts to SOL and shows circulating SOL. |
| `getRecentPerformanceSamples` | `[60]` | Up to 60 recent samples with transaction, slot and period counts → TPS and average transactions per slot. |

Operational details:

- **TPS.** Total transactions divided by total sample seconds across the returned samples. Average transactions per slot is total transactions divided by total slots.
- **Partial results are normal.** All four calls go through `Promise.allSettled`. If one fails, the rest of the pulse and the whole market report still render, and the failure appears under `warnings`.
- **Retries.** Up to two retries with linear backoff on network errors, HTTP 5xx, code `429` and code `-32005` (node behind). Timeout is 18 seconds per call.
- **Configurable endpoint.** The default is the public mainnet endpoint; `SOLANA_RPC_URL` points the client at a dedicated provider.
- **Read-only.** The client calls only the four methods above. No wallet, no signature, no transaction, no account or token-balance reads.

## Method

Everything is computed in `agent/breadth.mjs` from one snapshot. No model, no LLM, no hidden weighting; the memo is a pure function of the fetched data.

**Basket.** 20 fixed CoinGecko ids: ACS, AI16Z, BONK, DRIFT, GRASS, HNT, HONEY, IO, JTO, JUP, LAYER, MNDE, NOS, ORCA, PUMP, PYTH, RAY, RENDER, SOL, WIF. Membership is an array in code, not a runtime setting, and the id-to-symbol mapping lives next to it.

**Breadth.** The share of tracked tokens with a usable 7-day change that is positive:

```
breadth = positive 7-day changes / usable 7-day changes × 100
```

| Breadth | Label |
|---|---|
| 65% or higher | Broad |
| 40% to below 65% | Mixed |
| below 40% | Narrow |

**Median 7d.** The middle value of the sorted 7-day changes; with an even count, the average of the two middle values. One large cap cannot outvote the rest.

**Cap-weighted 7d.** `Σ(7-day change × market cap) / Σ(market cap)`. Compare it with the median: if the cap-weighted figure is much stronger, large caps are carrying the basket; if it is much weaker, they are lagging.

**Dispersion.** The best 7-day change minus the worst, in percentage points. A wide spread with low breadth points to rotation rather than a uniform bid.

**Market-cap buckets.** Large: $1B and above. Mid: $100M to below $1B. Small: below $100M. A token without a market cap is not placed in a bucket. Each bucket reports its token count, median 7-day change and total market cap.

**Context medians.** 24h and 30d medians are computed and included in the JSON; the dashboard and memo are built around the 7-day window.

The 40/65 thresholds are fixed labels, not statistical cutoffs, fitted values or backtested levels.

## Limitations

- **Curated basket, not the ecosystem.** The 20 names are chosen by hand. New launches, long-tail tokens and everything outside the list are not measured. A breadth reading here is the breadth of this basket, not of Solana as a whole.
- **Static membership.** There is no rebalancing and no automatic inclusion. If a token is renamed, delisted or stops being returned by CoinGecko, it can drop out of the snapshot.
- **Snapshot, not history.** Each run describes one moment. There is no database, no backfill and no breadth-over-time chart. Keeping the daily CLI files is the only history the project offers.
- **Missing rows change the math.** A token CoinGecko does not return is excluded from breadth and the median and named in `warnings`. In the cap-weighted figure its 7-day change is treated as zero, so read that number together with the warnings.
- **Rate limits on public endpoints.** The public CoinGecko API and the public Solana RPC can throttle, lag or fail. The app caches, retries and degrades to partial results, but it cannot make a public endpoint reliable.
- **Market data is aggregated.** Prices, market caps and volumes come from CoinGecko, not from DEX quotes. The dashboard does not model liquidity, slippage, FDV, unlocks or order books. Market cap is circulating, not fully diluted.
- **TPS is throughput.** It is computed from the RPC's recent performance samples and describes chain activity, not users, TVL or economic value.
- **No signals.** There are no buy/sell calls, forecasts, target prices or execution. The thresholds are heuristics for reading a snapshot, not a strategy.
- **USD only.** No FX conversion and no other quote currency.
- **Demo data drifts.** Screenshots and the video capture one moment. A later run will show different numbers.

## Screenshots

### Hero

![Landing page with the breadth headline, data status and a four-line reading guide](screenshots/hero.jpg)

### Dashboard

![KPI cards, breadth meter, 7-day bar chart and Solana pulse](screenshots/dashboard.jpg)

### Basket table

![The 20-token table with price, 24h, 7d, 30d change and market cap](screenshots/table.jpg)

### Narrow viewport

<img src="screenshots/mobile.jpg" alt="Solana Breadth on a phone-sized viewport" width="360">

## Demo video

A short walkthrough: start the server, read breadth and the median, compare the market-cap buckets, check the movers and the Solana pulse, and download the memo.

[Demo page](https://kekcekol.github.io/portfolio/hackathons/longtail-solana-breadth/demo/) · [MP4](./demo/solana-breadth-demo.mp4)

Both live in `demo/` and ship with the submission. The video is under three minutes.

## Hackathon

**Track:** Long Tail: Analytics, Data & Media — Superteam Earn × CoinGecko.

**Deadline:** 15 December 2026.

Built during the hackathon window, 1–15 December 2026. The repository contains the CoinGecko client, the Solana RPC client, the breadth calculations, the memo builder, the CLI, the HTTP server, the UI and these docs.

Track requirements and where they are met:

| Requirement | Where |
|---|---|
| Public GitHub repository | [Kekcekol/portfolio → hackathons/longtail-solana-breadth](https://github.com/Kekcekol/portfolio/tree/main/hackathons/longtail-solana-breadth) |
| Demo video, under 3 minutes | [demo page](https://kekcekol.github.io/portfolio/hackathons/longtail-solana-breadth/demo/) · [`demo/solana-breadth-demo.mp4`](./demo/solana-breadth-demo.mp4) |
| README with setup instructions | [Quick start](#quick-start) |
| `.env.example` without keys | [`.env.example`](.env.example), no key committed |
| "How CoinGecko API is used" section | [How CoinGecko API is used](#how-coingecko-api-is-used) |
| "How Solana is used" section | [How Solana is used](#how-solana-is-used) |
| 2–4 screenshots | Four images in [Screenshots](#screenshots) |
| CoinGecko attribution | [Attribution](#attribution), the UI footer and every memo |

## Repository layout

```
longtail-solana-breadth/
├── server.mjs            HTTP server: static UI, /api/breadth, /api/memo, /api/health
├── cli.mjs               headless run; writes out/solana-breadth-YYYY-MM-DD.md
├── package.json          no dependencies; start / agent / test / check scripts
├── .env.example          optional variables, empty key
├── .gitignore            .env, out/, demo frames
├── LICENSE               MIT
├── agent/
│   ├── breadth.mjs       basket, metrics, buckets, memo builder
│   ├── coingecko.mjs     /coins/markets client with a five-minute cache
│   └── solana.mjs        JSON-RPC client with retries and partial results
├── public/
│   ├── index.html        single-page dashboard
│   ├── styles.css        layout, dark theme, responsive rules
│   ├── app.js            fetch, render, copy and download
│   └── favicon.svg
├── test/
│   └── breadth.test.mjs  basket and memo tests
├── screenshots/          hero, dashboard, table, mobile
└── demo/                 demo page and MP4
```

## Attribution

Market data is provided by the [CoinGecko API](https://www.coingecko.com/en/api), used under CoinGecko's [attribution guidelines](https://www.coingecko.com/en/api/attribution). The attribution appears in three places: the dashboard footer links to the CoinGecko API page, every generated memo ends with `Data by CoinGecko API`, and this section.

Onchain data comes from the Solana JSON-RPC endpoint configured in `SOLANA_RPC_URL`, by default the public mainnet endpoint.

Solana Breadth is an independent hackathon project. It is not affiliated with, endorsed by or sponsored by CoinGecko, Superteam or the Solana Foundation.

## License

MIT. See [LICENSE](LICENSE).

Copyright (c) 2026 Oleg Kulakov (Kekcekol).

## Disclaimer

Solana Breadth is a research tool, not financial advice. It does not provide investment recommendations, trading signals or price forecasts. Data can be delayed, incomplete or wrong; verify anything you rely on against the source.
