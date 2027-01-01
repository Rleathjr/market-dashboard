// scen.js: the scenario tree. Four kinds of year (REG in data.js), three scenarios inside each, and a handful of
// levers inside each scenario. A scenario's return for a holding is a starting return plus the sum of its levers.
// Holding order everywhere: XLK XLF XLE XLV XLY XLP XLI XLU XLB XLRE XLC Treasuries Gold Cash

// Long-run yearly returns, in percent, that the model is centered on at the starting odds.
// premium: what the whole stock market is assumed to earn above cash. Sector returns follow from it (engine.js).
const LONGRUN={premium:3.5,bond:5.0,gold:4.0,cash:4.1};

// Levers. b: effect on each holding's yearly return, in percentage points, per `unit` of the lever.
// These sensitivities are judgments, set so that the scenarios roughly match past recessions (test/model.test.js lists
// what they are checked against). Treasuries move only with the 10-year yield, 6% for each point, so that a fall in
// yields isn't counted a second time through growth, inflation or fear.
const LEV={
growth:{n:'GDP Growth',d:'Against its usual pace',min:-6,max:4,step:.1,unit:1,s:' pts',b:[8,5.5,3,1.5,5.5,1,6,1,5,5.5,4.5,0,-.5,0]},
infl:{n:'Core Inflation',d:'Yearly rate',min:-3,max:4,step:.1,unit:1,now:['pce',3.4],b:[-4,-1,4,-1,-4,-1,-1.5,-1.5,1.5,-2,-3,0,4,0]},
rate:{n:'10-Year Yield',d:'Long-term borrowing cost',min:-3,max:3,step:.1,unit:1,now:['ust',5.03],b:[-4,1.5,0,-1.5,-2.5,-2,-1.5,-5,-1.5,-6,-3,-6,-4,0]},
fed:{n:'Fed Rate',d:'Middle of the target range',min:-4,max:3,step:.25,unit:1,now:['ffr',4.125],b:[-1,-.5,-.25,-.25,-1,0,-.5,-.75,-.5,-1.5,-.75,0,-1,1]},
credit:{n:'Credit Spreads',d:'Extra yield risky borrowers pay',min:-1,max:6,step:.1,unit:1,s:' pts',b:[-5.5,-7,-4,-2,-5.5,-1.5,-5,-2,-4.5,-7,-5,0,1.5,0]},
oil:{n:'Oil Price',d:'WTI crude',min:-60,max:120,step:5,unit:10,s:'%',b:[-.5,-.3,3,-.2,-1,-.3,-.4,-.2,0,-.2,-.3,0,.5,0]},
ai:{n:'AI Spending',d:'Against current plans',min:-70,max:60,step:5,unit:10,s:'%',b:[4,.5,.2,.2,.8,-.3,1.5,1,.8,.2,2,0,0,0]},
prod:{n:'Productivity Growth',d:'Against its usual pace',min:-1,max:3,step:.1,unit:1,s:' pts',b:[5,3,1,3,4,2,4,2,2.5,3,5,0,-1,0]},
usd:{n:'US Dollar',d:'Against other major currencies',min:-20,max:20,step:1,unit:10,s:'%',b:[-3,-.5,-3,-1.5,-1.5,-2,-3,0,-5,0,-1.5,0,-6,0]},
tariff:{n:'Tariffs',d:'Change in the average rate',min:-10,max:25,step:1,unit:5,s:' pts',b:[-3,-1,-1,-1.5,-4,-1.5,-3,.3,-1.5,-.5,-1,0,1.5,0]},
house:{n:'Home Prices',d:'Change over the year',min:-30,max:20,step:1,unit:10,s:'%',b:[.5,3,.2,.2,3,.2,1.5,0,2,2,.3,0,0,0]},
fear:{n:'Market Fear (VIX)',d:'Also makes prices swing more',min:-5,max:50,step:1,unit:10,now:['vix',14.82],raw:1,b:[-5,-5,-4,-2.5,-5,-2,-4.5,-2,-4.5,-4,-4.5,0,1.5,0]}};

// Scenarios. f: which kind of year (index into REG), sh: starting share of that kind, l: starting levers.
const SC=[
{id:'soft',f:0,n:'Soft Landing',d:'Inflation cools without a slump',sh:45,l:{growth:.5,infl:-.8,rate:-.5,fed:-.5}},
{id:'boom',f:0,n:'Productivity Boom',d:'AI makes workers much more efficient',sh:20,l:{prod:1,ai:15,growth:.8,infl:-.5,rate:.3}},
{id:'slow',f:0,n:'Slow And Steady',d:'Modest growth, few surprises',sh:35,l:{growth:-.2,infl:-.4,rate:-.2,credit:.1}},
{id:'long',f:1,n:'Higher For Longer',d:'The Fed keeps raising rates',sh:45,l:{fed:.75,rate:.5,growth:.6,infl:.3}},
{id:'melt',f:1,n:'AI Melt-Up',d:'A spending race drives a boom',sh:25,l:{ai:35,growth:.7,rate:.5,fear:5}},
{id:'comm',f:1,n:'Commodity Boom',d:'Raw materials surge with demand',sh:30,l:{oil:35,infl:.9,growth:.8,usd:-5,rate:.5}},
{id:'oils',f:2,n:'Oil Shock',d:'Supply is cut and prices jump',sh:35,l:{oil:60,infl:1.2,growth:-1.5,fear:14,rate:.4}},
{id:'trade',f:2,n:'Trade War',d:'Tariffs lift prices and cut trade',sh:35,l:{tariff:10,growth:-1.2,infl:.8,usd:5,rate:.3,fear:9}},
{id:'debt',f:2,n:'Debt Scare',d:'Lenders demand higher yields',sh:30,l:{rate:1.5,credit:1.8,usd:-6,growth:-1.2,fear:9}},
{id:'mild',f:3,n:'Mild Recession',d:'A short, shallow downturn',sh:50,l:{growth:-2.5,credit:1.3,fed:-1.5,rate:-1,fear:11}},
{id:'crunch',f:3,n:'Credit Crunch',d:'Banks stop lending',sh:22,l:{credit:3,growth:-3.5,house:-12,fed:-2.5,fear:20,rate:-1.5}},
{id:'bust',f:3,n:'AI Bust',d:'Spending plans collapse',sh:28,l:{ai:-45,growth:-1.8,credit:1.2,fear:15,rate:-.7}}];

// Sudden events over the next 12 months. p: starting odds in percent, m: one-time hit to each holding in percent.
// Their order is part of saved portfolios, so add new events at the end.
const EV=[
{id:'fed',n:'Fed Hike On January 27',p:85,src:['CME FedWatch, via Global Macro Week',U.g[1]],m:[-1,.5,0,-.5,-1,-.5,-.5,-1.5,-.5,-2,-.5,-.5,-1,0]},
{id:'cool',n:'Inflation Cools Faster Than Expected',p:25,m:[7,5,-3,3,7,2,5,5,3,9,5,4,3,0]},
{id:'ai',n:'AI And Chip Sell-Off',p:20,m:[-25,-6,-3,2,-10,3,-10,-8,-5,-2,-14,2,2,0]},
{id:'china',n:'US–China Trade Truce Breaks Down',p:20,m:[-12,-5,-4,-3,-9,-1,-9,-1,-6,-3,-5,1,4,0]},
{id:'oil',n:'Oil Price Shock',p:15,m:[-6,-5,20,-3,-10,-3,-7,-3,-3,-5,-6,-2,5,0]},
{id:'cred',n:'Credit Or Banking Stress',p:8,m:[-12,-25,-15,-5,-14,-3,-14,-5,-12,-18,-12,5,8,0]},
{id:'beat',n:'Profits Beat By A Wide Margin',p:20,m:[10,7,5,4,8,3,8,3,7,5,8,-1,-1,0]},
{id:'usd',n:'Dollar Slides 10%',p:12,m:[3,-1,4,1.5,1,1.5,3,0,5,0,1.5,-2,8,0]},
{id:'cyber',n:'Major Cyberattack',p:7,m:[-6,-10,-3,-3,-6,-2,-5,-7,-4,-4,-6,2,3,0]},
{id:'taiwan',n:'Taiwan Strait Crisis',p:4,m:[-30,-14,5,-7,-20,-4,-17,-5,-14,-9,-16,5,12,0]}];

// How strongly each event goes with each scenario, as a log odds ratio: 0 is no tie, 1 makes the odds of the event about
// 2.7 times as high. Illustrative guesses, by event id. Events not listed have no ties.
//         Soft Boom Slow  Long Melt Comm  Oil Trade Debt  Mild Crunch Bust
const EVENT_LINK = {
  fed:    [-.5, 0, -.5, 1.5, .7, .9, .5, .3, .3, -1.2, -1.8, -1.5],
  cool:   [1.6, .9, .6, -1.2, -.3, -1.3, -1.8, -1.2, -.6, .6, .7, .5],
  ai:     [-.6, -1.2, -.2, .2, -1, 0, .4, .5, .5, .6, 1.1, 2.5],
  china:  [-.5, -.3, -.2, 0, -.2, .2, .3, 2.5, .3, .2, .3, .3],
  oil:    [-.7, -.5, -.4, .2, .1, 1.3, 2.8, .2, .1, -.5, -.6, -.6],
  cred:   [-1, -1, -.5, .3, 0, -.2, .3, .3, 1.2, .7, 2.6, 1],
  beat:   [.6, 1.5, -.2, .3, 1.3, .4, -.8, -.8, -.7, -1.5, -2, -1.4],
  usd:    [.2, 0, .1, -.7, -.2, .6, 0, -.4, 1.5, .4, .3, .3],
  taiwan: [-.2, 0, 0, 0, 0, 0, .2, 1, .1, .1, .4, .6]
};
