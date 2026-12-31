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

The sheet holds `GOOGLEFINANCE` formulas and is published as CSV. The Worker keeps its address secret, reuses each reading for a minute, and falls back to the last good one if the sheet can't be reached. The browser then checks every quote's trading day and range before showing it.

A visitor's portfolio stays in their own browser. Nothing is sent to the server.

## Set It Up

1. **Publish the sheet.** File → Share → Publish to web → the `Feed` tab → Comma-separated values. Copy the link.
2. **Deploy.** In Cloudflare, go to Workers & Pages → Create application → GitHub, and choose this repository. Keep the name `market-dashboard`, or change `name` in `wrangler.jsonc` to match. Leave the build command empty.
3. **Add the link.** In the Worker, go to Settings → Variables and Secrets → Add. Choose Secret, name it `SHEET_CSV_URL`, paste the link and deploy.

Every push to the main branch then updates the site.

## Run It Locally

```
npm install
echo 'SHEET_CSV_URL="your published link"' > .dev.vars
npm run dev
npm test
```

## Good To Know

- Google Finance prices can lag by up to 20 minutes. Period changes leave out dividends.
- Oil, gold and the economic releases are set by hand in `public/data.js`, with their date.
- Google supplies this data for information only and limits professional use. See its [GOOGLEFINANCE notes](https://support.google.com/docs/answer/3093281).
- For learning, not investment advice.
