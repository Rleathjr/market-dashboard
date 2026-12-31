// Starting data. SEED is what shows until the first price update arrives. Economic readings are set by hand here.
const SECT={XLK:'Technology',XLF:'Financials',XLE:'Energy',XLV:'Health Care',XLY:'Consumer Discretionary',XLP:'Consumer Staples',XLI:'Industrials',XLU:'Utilities',XLB:'Materials',XLRE:'Real Estate',XLC:'Communication Services',SPY:'S&P 500'};
const IDS=Object.keys(SECT);
const SEED={
  savedAt: 1798751627188,
  asOf: "December 31, 2026 close",
  dates: ["December 31, 2026 close","December 31, 2026 close","December 31, 2026 close","December 31, 2026 close","December 31, 2026 close"],
  days: ["2026-12-31","2026-12-31","2026-12-31","2026-12-31","2026-12-31"],
  sectors: {
    XLK: [-1.37,-2.73,-1.54,13.21,87.47],
    XLF: [-0.96,-2.1,-3.41,0.24,40.59],
    XLE: [0.11,1.06,-0.55,40.33,126.09],
    XLV: [-0.58,-1.01,-0.63,16.06,27.52],
    XLY: [-0.72,-1.83,-3.77,-2.16,14.29],
    XLP: [-0.25,-1.27,-2.92,13.13,13.97],
    XLI: [-1.49,-2.52,-2.72,6.62,56.31],
    XLU: [-0.88,-2.45,-2.89,-0.16,19.08],
    XLB: [-0.43,-1.63,-5.38,7.87,7.97],
    XLRE: [-1.33,-3.25,0.32,8.3,-15.65],
    XLC: [-0.51,-3.48,2.73,-3.23,46.65],
    SPY: [-0.85,-2.27,-2.12,6.08,52.31]
  },
  kept: {},
  worldAsOf: "December 31, 2026 close",
  world: [
    ["spx","S&P 500","7,265.61",-0.9,"2026-12-31"],
    ["ndq","Nasdaq Composite","24,493.17",-0.96,"2026-12-31"],
    ["dji","Dow Jones","49,520.78",-0.88,"2026-12-31"],
    ["rut","Russell 2000","2,619.84",-0.96,"2026-12-31"],
    ["stoxx","Stoxx Europe 600","662.68",0.1,"2026-12-31"],
    ["ftse","FTSE 100","10,960.29",0.11,"2026-12-31"],
    ["dax","DAX","26,585.06",0.35,"2026-12-30"],
    ["nky","Nikkei 225","61,060.46",0.5,"2026-12-30"],
    ["hsi","Hang Seng","22,773.48",0.22,"2026-12-31"]
  ],
  macro: [
    ["pce","Core PCE Inflation","3.4%","Up from 3.3%, year on year"],
    ["gdp","GDP Growth","4.3%","Third quarter, annual rate"],
    ["ffr","Fed Funds Range","4.00–4.25%","Raised twice in 2026"],
    ["ust","10-Year Treasury","5.20%","Up 14 basis points on the day"],
    ["jobs","Jobless Claims","181,000","Weekly filings, as of December 28, 2026"],
    ["vix","VIX","17.69","Up 5.2% on the day"],
    ["oil","WTI Crude Oil","$79.89","As of December 28, 2026"],
    ["gold","Gold Futures","$3,608","As of December 28, 2026"],
    ["dxy","Dollar Index","107.48","Up 0.5% on the day"]
  ],
  readingsAsOf: "December 28, 2026"
};
const U={g:['Global Macro Week in Review','https://analysisofficial.substack.com/p/global-macro-week-in-review-dec-2125'],k:['Financial Frontier','https://kellyabbott1.substack.com/p/financial-frontier-daily-2026-12-24'],n:['Newsquawk','https://www.newsquawk.com/headlines/daily-us-opening-news---24th-december-2026']};
// ---- Model portfolio inputs. Holding order everywhere: 11 stock sectors, then Treasuries, gold, cash.
const AS=['XLK','XLF','XLE','XLV','XLY','XLP','XLI','XLU','XLB','XLRE','XLC','BND','GLD','CASH'];
const ANAME={...SECT,BND:'US Treasuries',GLD:'Gold',CASH:'Cash'};
// Yearly volatility in percent. Sectors: measured over the 252 trading days to December 24, 2026. Treasuries and gold: guesses.
const VOL=[32.3,15.9,24,17.3,20.6,16.1,19.6,15.9,19.3,14.9,18.7,6,18,0];
// Correlation of daily sector returns over the same 252 days.
const COR=[[1,.28,-.10,-.05,.51,-.32,.63,.01,.36,.03,.30],[.28,1,-.05,.45,.59,.27,.52,.19,.50,.51,.53],[-.10,-.05,1,-.04,-.28,.07,-.07,.11,-.02,-.06,-.15],[-.05,.45,-.04,1,.34,.55,.26,.27,.42,.53,.30],[.51,.59,-.28,.34,1,.24,.57,.16,.55,.42,.64],[-.32,.27,.07,.55,.24,1,.09,.41,.38,.54,.21],[.63,.52,-.07,.26,.57,.09,1,.36,.67,.40,.33],[.01,.19,.11,.27,.16,.41,.36,1,.37,.59,.05],[.36,.50,-.02,.42,.55,.38,.67,.37,1,.50,.33],[.03,.51,-.06,.53,.42,.54,.40,.59,.50,1,.37],[.30,.53,-.15,.30,.64,.21,.33,.05,.33,.37,1]];
// The four kinds of year. p: starting odds, vm: volatility multiple, cx: pull of stock correlations toward 1, bc: Treasury–stock correlation.
const REG=[
{id:'gold',n:'Steady Growth',d:'Growth holds, inflation eases',p:35,vm:.8,cx:0,bc:.1},
{id:'hot',n:'Overheating',d:'Strong growth, sticky inflation',p:22,vm:1,cx:0,bc:.3},
{id:'stag',n:'Stagflation',d:'Weak growth, high inflation',p:18,vm:1.25,cx:.25,bc:.4},
{id:'rec',n:'Recession',d:'Falling growth, falling inflation',p:25,vm:1.6,cx:.4,bc:-.3}];
// Rough index weights of the 11 sectors, in percent. Also the stock part of the preset mixes.
const BROAD=[33,13,4,10,10,6,9,2,2,2,9];
const mixOf=(stocks,bonds,gold,cash)=>[...BROAD.map(x=>+(x*stocks/100).toFixed(1)),bonds,gold,cash];
const PRE={bal:mixOf(60,35,5,0),gro:mixOf(90,5,5,0),def:[4,5,4,14,2,15,4,10,2,3,2,25,7,3],eq:[9.1,9.1,9.1,9.1,9.1,9.1,9.1,9.1,9.1,9.1,9,0,0,0]};
const PRENAME={bal:'Balanced 60/40',gro:'Growth',def:'Defensive',eq:'Equal Sectors'};

// Dated events found in the sources above. Past ones drop off by themselves.
const DATES=[['2027-01-15','Imperial Brands Deadline','Altria and Japan Tobacco must make a firm offer',U.k[1]],['2027-01-27','Fed Rate Decision','Markets see about an 85% chance of a hike',U.g[1]],['2027-07-10','US–China Truce Ends','Unless it is extended again',U.n[1]]];
