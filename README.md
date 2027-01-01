# Sector Market Dashboard

Built by [Randall Leath](https://github.com/Rleathjr). [See it live](https://market-dashboard.rfljreducation.workers.dev/).

A live view of US sectors and world markets, with a portfolio simulator and a lab of research tools drawn from probability and information theory. It runs on Cloudflare Workers with no framework and no build step.

## What It Does

- **Sectors:** a heat map of the 11 US stock sectors over a day, week, month, year and five years, each with its key players, its ten best and worst companies, and a timeline of events.
- **Assets:** rates and the yield curve, bond funds, commodities, crypto, and listed stand-ins for private markets.
- **Economy:** world indexes and key US readings against their normal ranges, each with its history and how it was revised.
- **Portfolio:** a simulator with probability-weighted regimes, twelve scenarios with adjustable levers, and event odds.
- **Your View:** three slots for saved views, each with a dated history. Simple 1 to 10 questions set the same odds and levers as the detailed controls.
- **Lab:** nine tools, among them entropy pooling, Kelly sizing, hierarchical risk parity and the deflated Sharpe ratio.
- **Base Rates**, inside the Lab: how long an edge lasts by industry, after Mauboussin.
- **Learn:** one quant finance concept a day, with a picture, a formula beside a worked example, and step-by-step hints.
- **Guides:** `guide.html` and `lab-guide.html` explain every screen and Lab tool for people with no finance background.

## How It Works

```
Google Finance → Google Sheet → src/worker.js (/api/prices) → public/prices.js checks it → the screens
```

The sheet holds `GOOGLEFINANCE` formulas. The Worker reads it as CSV, reuses each reading for a minute, and falls back to the last good one if the sheet can't be reached. The browser then checks every quote's trading day and range before showing it.

**Companies:** `src/movers.js` keeps the day, week, quarter and year of every S&P 500 company. A Durable Object asks Finnhub about a few each minute, within its free limits, and remembers the answers.

A visitor's portfolio stays in their own browser. Nothing is sent to the server.

## Deploy

The project is in the `market-dashboard` folder, and `wrangler.jsonc` beside this file points Cloudflare to it. In Cloudflare, go to Workers & Pages → Create application → GitHub and choose this repository. Every push to `main` then updates the site.

**News:** headlines come from [Finnhub](https://finnhub.io). Get a free key and add it in Cloudflare under Settings → Variables and Secrets, as a Secret named `FINNHUB_KEY`. Without it, the panels show links to news sites.

**Oil and the economy:** these come from [FRED](https://fred.stlouisfed.org). Get a free key at fredaccount.stlouisfed.org and add it the same way, named `FRED_KEY`. Gold comes from [XAUS](https://xaus.com) and needs no key.

Open `/api/status` on the live site to see whether each source is working.

To use your own prices, copy the sheet, share it as "Anyone with the link, Viewer", and put its address in `market-dashboard/src/worker.js`.

## Checks Before Every Deploy

`market-dashboard/test/model.test.js` checks that the model's numbers add up, point the right way and sit near past market years: stocks fall in a recession, Treasuries follow yields, two kinds of year can't both be near certain. Cloudflare runs it before each deploy and stops if anything fails.

## Run It Locally

```
npx wrangler dev
cd market-dashboard && npm test
```

## Good To Know

- Google Finance prices can lag by up to 20 minutes. Period changes leave out dividends.
- Oil is the daily spot price, which the Energy Information Administration publishes about once a week.
- This product uses the FRED® API but is not endorsed or certified by the Federal Reserve Bank of St. Louis.
- Google supplies this data for information only and limits professional use. See its [GOOGLEFINANCE notes](https://support.google.com/docs/answer/3093281).
- For learning, not investment advice.
