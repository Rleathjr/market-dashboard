// The companies of the S&P 500 and their sectors, as of December 31, 2026: ticker, name, sector fund. movers.js reads a
// newer list each week and falls back on this one. Source: github.com/datasets/s-and-p-500-companies (public domain).
export const MEMBERS = `MMM|3M|XLI
AOS|A. O. Smith|XLI
ABT|Abbott Laboratories|XLV
ABBV|AbbVie|XLV
ACN|Accenture|XLK
ADBE|Adobe Inc.|XLK
AMD|Advanced Micro Devices|XLK
AFL|Aflac|XLF
A|Agilent Technologies|XLV
APD|Air Products|XLB
ABNB|Airbnb|XLY
AKAM|Akamai Technologies|XLK
ALB|Albemarle Corporation|XLB
ALGN|Align Technology|XLV
ALLE|Allegion|XLI
LNT|Alliant Energy|XLU
ALL|Allstate|XLF
GOOGL|Alphabet Inc. (Class A)|XLC
GOOG|Alphabet Inc. (Class C)|XLC
MO|Altria|XLP
AMZN|Amazon|XLY
AMCR|Amcor|XLB
AEE|Ameren|XLU
AEP|American Electric Power|XLU
AXP|American Express|XLF
AIG|American International Group|XLF
AMT|American Tower|XLRE
AWK|American Water Works|XLU
AMP|Ameriprise Financial|XLF
AME|Ametek|XLI
AMGN|Amgen|XLV
APH|Amphenol|XLK
ADI|Analog Devices|XLK
AON|Aon plc|XLF
APA|APA Corporation|XLE
APO|Apollo Global Management|XLF
AAPL|Apple Inc.|XLK
AMAT|Applied Materials|XLK
APP|AppLovin|XLC
APTV|Aptiv|XLY
ACGL|Arch Capital Group|XLF
ADM|Archer Daniels Midland|XLP
ARES|Ares Management|XLF
ANET|Arista Networks|XLK
AJG|Arthur J. Gallagher & Co.|XLF
AIZ|Assurant|XLF
T|AT&T|XLC
ATO|Atmos Energy|XLU
ADSK|Autodesk|XLK
ADP|Automatic Data Processing|XLI
AZO|AutoZone|XLY
AVY|Avery Dennison|XLB
AXON|Axon Enterprise|XLI
BKR|Baker Hughes|XLE
BALL|Ball Corporation|XLB
BAC|Bank of America|XLF
BAX|Baxter International|XLV
BDX|Becton Dickinson|XLV
BRK.B|Berkshire Hathaway|XLF
BBY|Best Buy|XLY
BIIB|Biogen|XLV
BLK|BlackRock|XLF
BX|Blackstone Inc.|XLF
XYZ|Block, Inc.|XLF
BE|Bloom Energy|XLI
BNY|BNY Mellon|XLF
BA|Boeing|XLI
BKNG|Booking Holdings|XLY
BSX|Boston Scientific|XLV
BMY|Bristol Myers Squibb|XLV
AVGO|Broadcom|XLK
BR|Broadridge Financial Solutions|XLI
BRO|Brown & Brown|XLF
BF.B|Brown–Forman|XLP
BG|Bunge Global|XLP
BXP|BXP, Inc.|XLRE
CHRW|C.H. Robinson|XLI
CDNS|Cadence Design Systems|XLK
CPT|Camden Property Trust|XLRE
COF|Capital One|XLF
CAH|Cardinal Health|XLV
CCL|Carnival Corporation|XLY
CARR|Carrier Global|XLI
CVNA|Carvana|XLY
CASY|Casey's|XLP
CAT|Caterpillar Inc.|XLI
CBOE|Cboe Global Markets|XLF
CBRE|CBRE Group|XLRE
CDW|CDW Corporation|XLK
COR|Cencora|XLV
CNC|Centene Corporation|XLV
CNP|CenterPoint Energy|XLU
CF|CF Industries|XLB
CRL|Charles River Laboratories|XLV
SCHW|Charles Schwab Corporation|XLF
CHTR|Charter Communications|XLC
LNG|Cheniere Energy|XLE
CVX|Chevron Corporation|XLE
CMG|Chipotle Mexican Grill|XLY
CB|Chubb Limited|XLF
CHD|Church & Dwight|XLP
CIEN|Ciena|XLK
CI|Cigna|XLV
CINF|Cincinnati Financial|XLF
CTAS|Cintas|XLI
CSCO|Cisco|XLK
C|Citigroup|XLF
CFG|Citizens Financial Group|XLF
CLX|Clorox|XLP
CME|CME Group|XLF
CMS|CMS Energy|XLU
KO|Coca-Cola Company (The)|XLP
CTSH|Cognizant|XLK
COHR|Coherent Corp.|XLK
COIN|Coinbase|XLF
CL|Colgate-Palmolive|XLP
CMCSA|Comcast|XLC
FIX|Comfort Systems USA|XLI
COP|ConocoPhillips|XLE
ED|Consolidated Edison|XLU
STZ|Constellation Brands|XLP
CEG|Constellation Energy|XLU
COO|Cooper Companies (The)|XLV
CPRT|Copart|XLI
GLW|Corning Inc.|XLK
CPAY|Corpay|XLF
CSGP|CoStar Group|XLRE
COST|Costco|XLP
CRH|CRH plc|XLB
CRWD|CrowdStrike|XLK
CCI|Crown Castle|XLRE
CSX|CSX Corporation|XLI
CMI|Cummins|XLI
CVS|CVS Health|XLV
DHR|Danaher Corporation|XLV
DRI|Darden Restaurants|XLY
DDOG|Datadog|XLK
DVA|DaVita|XLV
DECK|Deckers Brands|XLY
DE|Deere & Company|XLI
DELL|Dell Technologies|XLK
DAL|Delta Air Lines|XLI
DVN|Devon Energy|XLE
DXCM|Dexcom|XLV
FANG|Diamondback Energy|XLE
DLR|Digital Realty|XLRE
DG|Dollar General|XLP
DLTR|Dollar Tree|XLP
D|Dominion Energy|XLU
DPZ|Domino's|XLY
DASH|DoorDash|XLY
DOV|Dover Corporation|XLI
DOW|Dow Inc.|XLB
DHI|D. R. Horton|XLY
DTE|DTE Energy|XLU
DUK|Duke Energy|XLU
DD|DuPont|XLI
ETN|Eaton Corporation|XLI
EBAY|eBay Inc.|XLY
ECHO|EchoStar|XLC
ECL|Ecolab|XLB
EIX|Edison International|XLU
EW|Edwards Lifesciences|XLV
ELV|Elevance Health|XLV
EME|Emcor|XLI
EMR|Emerson Electric|XLI
ETR|Entergy|XLU
EOG|EOG Resources|XLE
EQT|EQT Corporation|XLE
EFX|Equifax|XLI
EQIX|Equinix|XLRE
ERIE|Erie Indemnity|XLF
ESS|Essex Property Trust|XLRE
EL|Estée Lauder Companies (The)|XLP
EG|Everest Group|XLF
EVRG|Evergy|XLU
P|Everpure|XLK
ES|Eversource Energy|XLU
EXC|Exelon|XLU
EXE|Expand Energy|XLE
EXPE|Expedia Group|XLY
EXPD|Expeditors International|XLI
EXR|Extra Space Storage|XLRE
XOM|ExxonMobil|XLE
FFIV|F5, Inc.|XLK
FDS|FactSet|XLF
FICO|Fair Isaac|XLK
FAST|Fastenal|XLI
FRT|Federal Realty Investment Trust|XLRE
FDX|FedEx|XLI
FDXF|FedEx Freight|XLI
FERG|Ferguson Enterprises|XLI
FIS|Fidelity National Information Services|XLF
FITB|Fifth Third Bancorp|XLF
FSLR|First Solar|XLK
FE|FirstEnergy|XLU
FISV|Fiserv|XLF
FLEX|Flex Ltd.|XLK
F|Ford Motor Company|XLY
FTNT|Fortinet|XLK
FTV|Fortive|XLI
FOXA|Fox Corporation (Class A)|XLC
FOX|Fox Corporation (Class B)|XLC
BEN|Franklin Resources|XLF
FCX|Freeport-McMoRan|XLB
GRMN|Garmin|XLY
IT|Gartner|XLK
GE|GE Aerospace|XLI
GEHC|GE HealthCare|XLV
GEV|GE Vernova|XLI
GEN|Gen Digital|XLK
GNRC|Generac|XLI
GD|General Dynamics|XLI
GIS|General Mills|XLP
GM|General Motors|XLY
GPC|Genuine Parts Company|XLY
GILD|Gilead Sciences|XLV
GPN|Global Payments|XLF
GL|Globe Life|XLF
GDDY|GoDaddy|XLK
GS|Goldman Sachs|XLF
HAL|Halliburton|XLE
HIG|Hartford (The)|XLF
HAS|Hasbro|XLY
HCA|HCA Healthcare|XLV
DOC|Healthpeak Properties|XLRE
HSIC|Henry Schein|XLV
HSY|Hershey Company (The)|XLP
HPE|Hewlett Packard Enterprise|XLK
HLT|Hilton Worldwide|XLY
HD|Home Depot (The)|XLY
HONA|Honeywell Aerospace|XLI
HON|Honeywell Technologies|XLI
HRL|Hormel Foods|XLP
HST|Host Hotels & Resorts|XLRE
HWM|Howmet Aerospace|XLI
HPQ|HP Inc.|XLK
HUBB|Hubbell Incorporated|XLI
HUM|Humana|XLV
HBAN|Huntington Bancshares|XLF
HII|Huntington Ingalls Industries|XLI
IBM|IBM|XLK
IEX|IDEX Corporation|XLI
IDXX|Idexx Laboratories|XLV
ITW|Illinois Tool Works|XLI
ILMN|Illumina, Inc.|XLV
INCY|Incyte|XLV
IR|Ingersoll Rand|XLI
PODD|Insulet Corporation|XLV
INTC|Intel|XLK
IBKR|Interactive Brokers|XLF
ICE|Intercontinental Exchange|XLF
IFF|International Flavors & Fragrances|XLB
IP|International Paper|XLB
INTU|Intuit|XLK
ISRG|Intuitive Surgical|XLV
IVZ|Invesco|XLF
INVH|Invitation Homes|XLRE
IQV|IQVIA|XLV
IRM|Iron Mountain|XLRE
JBHT|J.B. Hunt|XLI
JBL|Jabil|XLK
JKHY|Jack Henry & Associates|XLF
J|Jacobs Solutions|XLI
JNJ|Johnson & Johnson|XLV
JCI|Johnson Controls|XLI
JPM|JPMorgan Chase|XLF
KDP|Keurig Dr Pepper|XLP
KEY|KeyCorp|XLF
KEYS|Keysight Technologies|XLK
KMB|Kimberly-Clark|XLP
KIM|Kimco Realty|XLRE
KMI|Kinder Morgan|XLE
KKR|KKR & Co.|XLF
KLAC|KLA Corporation|XLK
KHC|Kraft Heinz|XLP
KR|Kroger|XLP
LHX|L3Harris|XLI
LH|Labcorp|XLV
LRCX|Lam Research|XLK
LVS|Las Vegas Sands|XLY
LDOS|Leidos|XLI
LEN|Lennar|XLY
LII|Lennox International|XLI
LLY|Lilly (Eli)|XLV
LIN|Linde plc|XLB
LYV|Live Nation Entertainment|XLC
LMT|Lockheed Martin|XLI
L|Loews Corporation|XLF
LOW|Lowe's|XLY
LULU|Lululemon Athletica|XLY
LITE|Lumentum|XLK
LYB|LyondellBasell|XLB
MTB|M&T Bank|XLF
MPC|Marathon Petroleum|XLE
MAR|Marriott International|XLY
MRSH|Marsh McLennan|XLF
MLM|Martin Marietta Materials|XLB
MRVL|Marvell Technology|XLK
MAS|Masco|XLI
MA|Mastercard|XLF
MKC|McCormick & Company|XLP
MCD|McDonald's|XLY
MCK|McKesson|XLV
MDT|Medtronic|XLV
MRK|Merck & Co.|XLV
META|Meta Platforms|XLC
MET|MetLife|XLF
MTD|Mettler Toledo|XLV
MGM|MGM Resorts|XLY
MCHP|Microchip Technology|XLK
MU|Micron Technology|XLK
MSFT|Microsoft|XLK
MAA|Mid-America Apartment Communities|XLRE
MRNA|Moderna|XLV
MDLZ|Mondelez International|XLP
MPWR|Monolithic Power Systems|XLK
MNST|Monster Beverage|XLP
MCO|Moody's Corporation|XLF
MS|Morgan Stanley|XLF
MSI|Motorola Solutions|XLK
MSCI|MSCI|XLF
NDAQ|Nasdaq, Inc.|XLF
NTAP|NetApp|XLK
NFLX|Netflix|XLC
NEM|Newmont|XLB
NWSA|News Corp (Class A)|XLC
NWS|News Corp (Class B)|XLC
NEE|NextEra Energy|XLU
NKE|Nike, Inc.|XLY
NI|NiSource|XLU
NDSN|Nordson Corporation|XLI
NSC|Norfolk Southern|XLI
NTRS|Northern Trust|XLF
NOC|Northrop Grumman|XLI
NCLH|Norwegian Cruise Line Holdings|XLY
NRG|NRG Energy|XLU
NUE|Nucor|XLB
NVDA|Nvidia|XLK
NVR|NVR, Inc.|XLY
NXPI|NXP Semiconductors|XLK
ORLY|O'Reilly Automotive|XLY
OXY|Occidental Petroleum|XLE
OKTA|Okta, Inc.|XLK
ODFL|Old Dominion|XLI
OMC|Omnicom Group|XLC
ON|ON Semiconductor|XLK
OKE|Oneok|XLE
ORCL|Oracle Corporation|XLK
OTIS|Otis Worldwide|XLI
PCAR|Paccar|XLI
PKG|Packaging Corporation of America|XLB
PLTR|Palantir Technologies|XLK
PANW|Palo Alto Networks|XLK
PH|Parker Hannifin|XLI
PAYX|Paychex|XLI
PYPL|PayPal|XLF
PNR|Pentair|XLI
PEP|PepsiCo|XLP
PFE|Pfizer|XLV
PCG|PG&E Corporation|XLU
PM|Philip Morris International|XLP
PSX|Phillips 66|XLE
PNW|Pinnacle West Capital|XLU
PNC|PNC Financial Services|XLF
PPG|PPG Industries|XLB
PPL|PPL Corporation|XLU
PFG|Principal Financial Group|XLF
PG|Procter & Gamble|XLP
PGR|Progressive Corporation|XLF
PLD|Prologis|XLRE
PRU|Prudential Financial|XLF
PTC|PTC Inc.|XLK
PEG|Public Service Enterprise Group|XLU
PSA|Public Storage|XLRE
PHM|PulteGroup|XLY
Q|Qnity Electronics|XLK
QCOM|Qualcomm|XLK
PWR|Quanta Services|XLI
DGX|Quest Diagnostics|XLV
RL|Ralph Lauren Corporation|XLY
RJF|Raymond James Financial|XLF
RDDT|Reddit|XLC
O|Realty Income|XLRE
REG|Regency Centers|XLRE
REGN|Regeneron Pharmaceuticals|XLV
RF|Regions Financial Corporation|XLF
RSG|Republic Services|XLI
RMD|ResMed|XLV
RVTY|Revvity|XLV
HOOD|Robinhood Markets|XLF
RKT|Rocket Companies|XLF
ROK|Rockwell Automation|XLI
ROIV|Roivant Sciences|XLV
ROL|Rollins, Inc.|XLI
ROP|Roper Technologies|XLK
ROST|Ross Stores|XLY
RCL|Royal Caribbean Group|XLY
RTX|RTX Corporation|XLI
SPGI|S&P Global|XLF
CRM|Salesforce|XLK
SNDK|Sandisk|XLK
SBAC|SBA Communications|XLRE
SLB|Schlumberger|XLE
STX|Seagate Technology|XLK
SRE|Sempra|XLU
NOW|ServiceNow|XLK
SN|SharkNinja|XLY
SHW|Sherwin-Williams|XLB
SPG|Simon Property Group|XLRE
SKYD|Skydance|XLC
SWKS|Skyworks Solutions|XLK
SJM|J.M. Smucker Company (The)|XLP
SW|Smurfit Westrock|XLB
SNA|Snap-on|XLI
SOLV|Solventum|XLV
SO|Southern Company|XLU
LUV|Southwest Airlines|XLI
SWK|Stanley Black & Decker|XLI
SBUX|Starbucks|XLY
STT|State Street Corporation|XLF
STLD|Steel Dynamics|XLB
STE|Steris|XLV
SYK|Stryker Corporation|XLV
SMCI|Supermicro|XLK
SYF|Synchrony Financial|XLF
SNPS|Synopsys|XLK
SYY|Sysco|XLP
TMUS|T-Mobile US|XLC
TROW|T. Rowe Price|XLF
TTWO|Take-Two Interactive|XLC
TPR|Tapestry, Inc.|XLY
TRGP|Targa Resources|XLE
TGT|Target Corporation|XLP
TEL|TE Connectivity|XLK
TDY|Teledyne Technologies|XLK
TER|Teradyne|XLK
TSLA|Tesla, Inc.|XLY
TXN|Texas Instruments|XLK
TPL|Texas Pacific Land Corporation|XLE
TXT|Textron|XLI
TMO|Thermo Fisher Scientific|XLV
TJX|TJX Companies|XLY
TKO|TKO Group Holdings|XLC
TSCO|Tractor Supply|XLY
TT|Trane Technologies|XLI
TDG|TransDigm Group|XLI
TRV|Travelers Companies (The)|XLF
TRMB|Trimble Inc.|XLK
TFC|Truist Financial|XLF
TWLO|Twilio|XLK
TYL|Tyler Technologies|XLK
TSN|Tyson Foods|XLP
USB|U.S. Bancorp|XLF
UBER|Uber|XLI
UDR|UDR, Inc.|XLRE
ULTA|Ulta Beauty|XLY
UNP|Union Pacific Corporation|XLI
UAL|United Airlines Holdings|XLI
UPS|United Parcel Service|XLI
URI|United Rentals|XLI
UNH|UnitedHealth Group|XLV
UHS|Universal Health Services|XLV
VLO|Valero Energy|XLE
VEEV|Veeva Systems|XLV
VTR|Ventas|XLRE
VLTO|Veralto|XLI
VRSN|Verisign|XLK
VRSK|Verisk Analytics|XLI
VZ|Verizon|XLC
VRTX|Vertex Pharmaceuticals|XLV
VRT|Vertiv|XLI
VTRS|Viatris|XLV
VICI|Vici Properties|XLRE
V|Visa Inc.|XLF
VST|Vistra Corp.|XLU
VMRK|Vivmark Residential|XLRE
VMC|Vulcan Materials Company|XLB
VYLR|Vylor|XLP
WRB|W. R. Berkley Corporation|XLF
GWW|W. W. Grainger|XLI
WAB|Wabtec|XLI
WMT|Walmart|XLP
DIS|Walt Disney Company (The)|XLC
WM|Waste Management|XLI
WAT|Waters Corporation|XLV
WEC|WEC Energy Group|XLU
WFC|Wells Fargo|XLF
WELL|Welltower|XLRE
WST|West Pharmaceutical Services|XLV
WDC|Western Digital|XLK
WY|Weyerhaeuser|XLRE
WSM|Williams-Sonoma, Inc.|XLY
WMB|Williams Companies|XLE
WTW|Willis Towers Watson|XLF
WDAY|Workday, Inc.|XLK
WYNN|Wynn Resorts|XLY
XEL|Xcel Energy|XLU
XYL|Xylem Inc.|XLI
YUM|Yum! Brands|XLY
ZBRA|Zebra Technologies|XLK
ZBH|Zimmer Biomet|XLV
ZTS|Zoetis|XLV`;
