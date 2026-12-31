# Sector Market Dashboard

A live view of US sectors and world markets, with a portfolio simulator and a lab of research tools drawn from probability and information theory. It runs on Cloudflare Workers with no framework and no build step.

## What It Does

- **Sectors:** a heat map of the 11 US stock sectors over a day, week, month, year and five years.
- **Economy:** world indexes, rates, and key US readings against their normal ranges.
- **Portfolio:** a simulator with probability-weighted regimes, twelve scenarios with adjustable levers, and event odds.
- **Lab:** nine tools, among them entropy pooling, Kelly sizing, hierarchical risk parity and the deflated Sharpe ratio.
- **Base Rates:** how long an edge lasts by industry, after Mauboussin.
- **Learn:** one quant finance concept a day, with a picture, a formula beside a worked example, and step-by-step hints.

## How It Works

```
Google Finance → Google Sheet → src/worker.js (/api/prices) → public/prices.js checks it → the screens
```

The sheet holds `GOOGLEFINANCE` formulas. The Worker reads it as CSV, reuses each reading for a minute, and falls back to the last good one if the sheet can't be reached. The browser then checks every quote's trading day and range before showing it.

A visitor's portfolio stays in their own browser. Nothing is sent to the server.

## Deploy

The project is in the `market-dashboard` folder, and `wrangler.jsonc` beside this file points Cloudflare to it. In Cloudflare, go to Workers & Pages → Create application → GitHub and choose this repository. Every push to `main` then updates the site.

**News:** headlines come from [Finnhub](https://finnhub.io). Get a free key and add it in Cloudflare under Settings → Variables and Secrets, as a Secret named `FINNHUB_KEY`. Without it, the panels show links to news sites.

To use your own prices, copy the sheet, share it as "Anyone with the link, Viewer", and put its address in `market-dashboard/src/worker.js`.

## Run It Locally

```
npx wrangler dev
cd market-dashboard && npm test
```

## Good To Know

- Google Finance prices can lag by up to 20 minutes. Period changes leave out dividends.
- Oil, gold and the economic releases are set by hand in `public/data.js`, with their date.
- Google supplies this data for information only and limits professional use. See its [GOOGLEFINANCE notes](https://support.google.com/docs/answer/3093281).
- For learning, not investment advice.
