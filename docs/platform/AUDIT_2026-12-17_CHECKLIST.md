# Independent audit (17 Dec 2026) — improvement checklist

Source: the owner's independent audit of the preview site. Every section, subsection and point from it is listed here, so nothing is missed. Update this file in the same commit as the work. The general platform log stays in [IMPLEMENTATION_CHECKLIST.md](./IMPLEMENTATION_CHECKLIST.md) (row M3al onward).

Status: ✅ done · 🟡 in progress / partly done · ⬜ not started · 🔒 needs the owner or an outside party (what is needed is noted) · ➖ already true before the audit (checked, nothing to change)

House rules that apply throughout: no simulated status, invented specs or placeholder numbers in production; unknown stays unknown. Shared maths lives in `lib/energy/engine` (bump `CALC_ENGINE_VERSION` on any formula change).

**Work order** follows the audit's roadmap (§27). Phase 1 is stabilisation, Phase 2 accuracy and integration, Phase 3 customer experience, Phase 4 commercialisation and Phase 5 expansion.

---

## Root causes found before any work

| Finding | Cause | Fix |
|---|---|---|
| Map, bookings and installers fail on the preview | `/api/map/stations` and `/api/bookings` return HTTP 500 because the preview database lacks the energy-platform tables (`prisma/sql/energy-platform-pr48.sql` hasn't been run there). | 🔒 Owner runs the SQL file on that database. Code: honest failure states and cached fallbacks (P0.1–P0.3). |
| EV tools disagree by J$13,591 | `/ev-costs` uses 52 weeks a year and 10% home-charging losses. `/home-charging` uses 30.4-day months and **no** losses. | One shared engine function (P0.4). |
| Checkout shows six parishes | `lib/delivery.ts` `PARISHES` lists only six. | All 14 parishes in one rate table (P0.5). |
| "Power stations from J$15,000" | The foldable solar panel is catalogued as `stations`. | Category floors from the right products only (P0.7). |
| Bill Explainer has no tariff | No approved tariff record exists in Reference data. | 🔒 Owner approves the current JPS tariff in Admin → Reference data. Code: clearer "awaiting" state (P0.6). |

---

## §2 Critical issues

### P0 — critical functionality and accuracy
| ID | Item | Status | Notes |
|---|---|---|---|
| P0.1 | EV charging map: restore location retrieval and provide cached data | ✅ | Code done: when the registry can't be read the API serves the owner's last-known list (27 stations, all 'status unknown', marked), the page shows a warning + retry, the count reads 'unavailable' not 0, and each browser keeps its last good copy. 🔒 Run the SQL for live data. |
| P0.2 | Installer directory: restore it and add fallback content | ✅ | Code done: failure and empty states offer a retry and a callback request. 🔒 Run the SQL. |
| P0.3 | Appointment booking: restore it and add a working enquiry alternative | ✅ | Code done: calendar failure or no services → callback request keeping service, parish, property type, time and contact preference (/api/callback → Leads). 🔒 Run the SQL and add services. |
| P0.4 | EV electricity costs: one methodology | ✅ | Engine 1.10.0 `drivingEnergy()` + `homeChargingCost()`; 365.25-day year; car kWh vs metered kWh shown in both tools. |
| P0.5 | Delivery coverage: all 14 parishes | ✅ | |
| P0.6 | JPS tariff: verified tariff management | 🟡 | Workflow done. Researched 23 Dec 2026: published OUR rates are 2023 and the fuel and IPP charges move monthly, so nothing was approved. Needs a recent JPS bill from the owner. |
| P0.7 | Product pricing: generate homepage prices from active inventory | ✅ | lib/productKind.ts: floors count only in-stock products whose wording matches the card; admin Inventory flags mis-filed products. 🔒 Re-file the two Lightning cables (filed under Power banks) in Admin. |
| P0.8 | Solar service availability: one status shown everywhere | ✅ | lib/serviceStatus.ts + ServiceStatusBadge used on Services, Contact, /energy, Going Solar and the quote form. Solar installation set to 'Coming soon' (matches live). 🔒 Owner to confirm the real status. |

### P1 — high-priority customer experience
| ID | Item | Status | Section |
|---|---|---|---|
| P1.1 | Energy tools easy to find from the homepage | ✅ | Nav Energy Tools menu, /tools hub, hero CTA and needs section. |
| P1.2 | Business Energy Checkup: no sign-in barrier for a first look | ✅ | Guest outage-cost calculator on /business-power-continuity (engine businessOutageCost). |
| P1.3 | Product specifications and claims reconciled | 🟡 | §3.3 and §5.2 done except 3.3e (ports/simultaneous charging), which needs verified specs 🔒. |
| P1.4 | Stronger compatibility guidance in the shop | ✅ | Compatibility block on every product page, connector-aware search and Find My Power accessories. |
| P1.5 | Calculator results no more certain than their assumptions | ✅ | §10.1 and §19.2 done. Every calculator result now carries a 'How reliable' panel naming what was entered, taken from an approved published record, or assumed — built from the same inputs as 'How this was worked out' (workingsReliability), so the two can't disagree: EV costs and ownership, generator, pump, home charging, export credit, backup runtime, outage cost, loan calculator, solar worth, solar estimator, solar designer, production health check, My Energy scenarios and the trip planner. Preferences and side tests (reserve to keep, rate-rise line) don't count as uncertainty. No numeric confidence score is invented. |
| P1.6 | Floating assistant doesn't cover content on mobile | ✅ | Launcher sits above the bottom bar, smaller on phones, hides while a page field is focused (browser-checked 390px). |
| P1.7 | Homepage communicates the full business | ✅ | §3 |
| P1.8 | Useful failure states on JavaScript-loaded pages | ✅ | §24.3 |

---

## §3 Homepage
| ID | Item | Status | Notes |
|---|---|---|---|
| 3.1a | Hero: supporting line ("Smarter power for everyday life in Jamaica" plus the four things you can do) | ✅ | |
| 3.1b | Hero actions: **Shop Power Solutions** and **Explore Energy Tools**, plus a "Help me find what I need" shortcut | ✅ | |
| 3.1c | Hero: reduce the empty space above the heading on mobile | ✅ | |
| 3.1d | Hero visual moving through power banks → backup → solar → EV → dashboard, lightweight, with a static fallback and reduced-motion support | ✅ | Uses the existing /energy imagery. |
| 3.2 | "What can we help you with today?" section with 8 needs and where each goes | ✅ | |
| 3.3a | Flagship section driven by product data (price, stock, variants, warranty) | ✅ | |
| 3.3b | Device-specific charge estimates instead of "three full phone charges" | ✅ | chargesFor() using published battery sizes and a stated 65% conversion efficiency; shown as an estimate. |
| 3.3c | Warranty shown the same as the product page | ✅ | |
| 3.3d | "Configure yours" goes to the product itself | ✅ | |
| 3.3e | Ports (input/output/both) and simultaneous-charging limits | 🟡 | Anker 548 and IFIDOL ports recorded from the makers' published specifications (lib/catalogue/verifiedSpecs.ts). Others need label photos. |
| 3.3f | "How many times will it charge your phone?" device selector | ✅ | |
| 3.4 | Category "from" prices exclude unavailable, disabled, wrongly categorised and unrelated items | ✅ | Same as P0.7. |
| 3.5a | Service availability statuses (Available now / Free online tool / Pilot / Coming soon / Under development) | ✅ | Same as P0.8. |
| 3.5b | Move the detailed roadmap to About and keep the homepage for things people can use now | ✅ | Roadmap moved to /about#roadmap with a 'Where things stand today' status list. |

## §4 Navigation and information architecture
| ID | Item | Status | Notes |
|---|---|---|---|
| 4.1 | Desktop nav: Shop · Energy Tools · Solutions · Learn · About · My Energy, plus search, cart and account | ✅ | |
| 4.2 | Energy Tools menu grouped (electricity & appliances, solar & backup, EV & transport, storm) | ✅ | |
| 4.3 | Solutions (homes, businesses & farms, installation & advice) and Learn (guides, education) | ✅ | |
| 4.4 | Mobile bottom bar: Home · Shop · Tools · My Energy · Cart | ✅ | |
| 4.5 | Assistant sits above the bottom bar and never covers inputs, results or actions | ✅ | P1.6 |
| 4.6 | Footer tools easier to discover | ✅ | Covered by 4.2 and 3.2. |

## §5 Shop and e-commerce
| ID | Item | Status | Notes |
|---|---|---|---|
| 5.1a | Per-category filters (capacity, wattage, ports, connector, length, Wh, output…) | 🟡 | Price, connector, capacity, wattage, MagSafe, stock, brand — shown only when they split the products in view. 🔒 Power-station Wh/output/chemistry filters need verified figures first. |
| 5.1b | Search that understands needs ("charger for iPhone 15", "under J$6,000", "keep my Wi-Fi working") | ✅ | lib/shop/intent.ts: price, mAh, device → connector, appliance → backup, wireless; shows what it understood (all 5 audit queries tested). |
| 5.2a | Product page reordered into a decision tool (11-part structure) | ✅ | Fits · Delivery · Specifications · What it powers · Compare · Warranty · Reviews · FAQ, with an on-page nav. No product videos exist yet. Removed the untrue 'Verified purchase' review label and invented stat-band fallbacks. |
| 5.2b | Power-station spec table: model, Wh, usable Wh, continuous and surge W, AC V/Hz, chemistry, solar input, charge time, cycles, weight, warranty | ✅ | lib/catalogue/specSheet.ts from verified evidence only; added chemistry, cycle life, charge time and weight fields. 🔒 Values need entering in Admin → Catalogue. |
| 5.2c | "Calculate how long this will power my home" button that pre-fills the backup calculator | ✅ | Pre-fills /storm-ready#backup-runtime with verified Wh/basis/continuous/surge; devices come from My Energy. |
| 5.2d | What it can and can't power | ✅ | Typical appliance watts vs VERIFIED continuous output; motors always 'check the label'. Empty until output is verified. |
| 5.3a | Comparison: cost per Wh, est. phone charges, recommended for | ✅ | Cost per 1,000 mAh (per-Wh needs verified cell voltage), est. phone charges, listed output, recommended for. |
| 5.3b | Plain-language summary under the comparison | ✅ | |
| 5.4a | Find My Power: extra questions (devices, simultaneous, hours without power, portable/stationary, budget, fast charging, emergencies, AC, existing solar) | ✅ | |
| 5.4b | Three results: best affordable, best match, best long-term value, each with why, performance, limits, stock, alternatives and accessories | ✅ | lib/shop/recommend.ts; tested. |
| 5.4c | Honest "nothing we sell fits this" result | ✅ | E.g. fridge vs the 87 W station → honest no-fit with next steps. |

## §6 Cart, checkout and delivery
| ID | Item | Status | Notes |
|---|---|---|---|
| 6.1a | All 14 parishes | ✅ | P0.5 |
| 6.1b | One central delivery rate table | ➖ | `lib/delivery.ts` already is; extended. |
| 6.1c | Services available per parish | ✅ | |
| 6.1d | Knutsford Express branch selection | ✅ | Free-text branch field for Knutsford parishes, saved with the address. 🔒 Owner's branch list would make it a dropdown. |
| 6.1e | Collection requirements (ID, order number) | ✅ | |
| 6.1f | Estimated arrival dates | ✅ | |
| 6.1g | Same delivery choice in cart and checkout | ✅ | Cart now offers parish + standard/express with the same rate-sheet fee as checkout (deliveryFee), saved with the cart; checkout starts from that choice and writes changes back. Browser: express to St. Ann J$1,400 in both, total J$9,400. |
| 6.1h | Explain why an option is unavailable | ✅ | |
| 6.2a | Free-delivery threshold and remaining spend | ✅ | |
| 6.2b | Full order total throughout checkout | ✅ | |
| 6.2c | Guest checkout | ✅ | Checkout shows 'Checking out as a guest — no account needed' to signed-out visitors, with an optional sign-in link that returns to checkout. |
| 6.2d | Editable contact details before confirming | ✅ | Review step lists name, phone and email with Edit links for contact, delivery, payment and address, each returning to that step. |
| 6.2e | Jamaican and international phone validation | ✅ | Reuses `normalizeWhatsAppNumber`. |
| 6.2f | Clear confirmation and tracking | ➖ | `/track` exists; checked. |
| 6.2g | Pickup vs delivery choice persists from cart to checkout | ✅ | |

## §7–8 Energy platform and My Energy
| ID | Item | Status | Notes |
|---|---|---|---|
| 8.1 | Dashboard overview first (monthly kWh, daily kWh, monthly cost, top appliance, backup hours, solar potential, storm readiness, savings), each clickable with "how this was worked out" | ✅ | lib/energy/dashboard.ts: 8 figures from bill / equipment / saved battery / solar estimate / storm checklist; each opens 'How this was worked out'. Savings stays 'Needs an assessment'. |
| 8.2 | Guided onboarding by goal (bill, spend less, outages, solar, business, EV), asking only what's needed | ✅ | GoalStart: bill, spend less, outages, solar, business, EV; ?goal= deep links; outage path adds the essentials set in one tap. |
| 8.3 | Appliance record fields: make/model, rated and measured W, hours, duty cycle, surge, power factor, quantity, time of use, criticality, seasonal use, source, confidence | ✅ | Make/model, rated and measured W, hours, duty cycle, surge, power factor, quantity, time of use, criticality, months a year, inverter, source (evidence basis) recorded. Months a year gives a year-average monthly use on the dashboard. Time of use now feeds the solar tools (engine 1.22.0 timeOfUseSplit): the designer offers 'about X% after dark' and the estimator 'about X% while the sun is up' from the appliance list, applied only when the visitor clicks Use; it refuses below 60% of energy with a time set and names the appliances missing one. |
| 8.4 | Jamaican appliance presets (AC inverter/non-inverter by BTU, fridge, freezer, pump, instant heater, electric shower, stove, rice cooker, air fryer, fans, iron, washer, TV, display case, router, security, console, commercial) | ✅ | 25 one-tap presets in 6 groups (Business group on business properties) plus label-only presets (AC 9k–24k BTU inverter/non-inverter, instant heater, electric shower) that open the form. |
| 8.5 | AC by BTU, efficiency and inverter, or measured use | ✅ | Input W, or BTU/h + EER, or meter reading; inverter flag; optional measured share of rated input replaces the 50–100% assumption. |
| 8.6 | Bill reconciliation: "your equipment explains 242 of 300 kWh, 58 kWh unexplained" with help to find the gap | ✅ | Engine 1.12.0 explainUsage(): 'explains X of Y kWh — Z unexplained', ±10% match band, too-high warning, where-to-look hints. |

## §9 Bill Explainer
| ID | Item | Status | Notes |
|---|---|---|---|
| 9.0 | Functional test (300 kWh, J$15,000, 30 days) | ➖ | Passed in the audit; becomes regression tests KE-002 and KE-003. |
| 9.1a | Versioned tariff records (category, effective/expiry dates, energy, fixed, fuel, taxes, thresholds, source, verification date, approval) | ➖ | Exists (M3a). |
| 9.1b | Historical bills use the tariff in force for that period | ✅ | Tariff fetched for the bill’s period start (/api/refdata ?date=), with ‘Rate used: … in force on …’ shown. |
| 9.1c | Customer averages kept apart from official rates | ➖ | Checked. |
| 9.1d | 🔒 Approve the current JPS tariff | 🔒 | Owner, in Admin → Reference data. |
| 9.2a | A. What happened | ✅ | |
| 9.2b | B. Why it might have happened, as possibilities | ✅ | Possibilities only, driven by which of the four effects moved; estimated-reading catch-up only when the previous bill was estimated. |
| 9.2c | C. What you can do | ✅ | |
| 9.2d | D. What you could save: conservative, expected and optimistic, with assumptions | ✅ | 5% / 10% / 20% cuts priced at the approved tariff’s last-kWh price, else the bill’s own average (labelled), fixed charges excluded (lib/bills/interpret.ts). |
| 9.3a | Bill upload: field-by-field confidence and highlighted uncertain readings | ✅ | Existing per-field confidence highlights (‘Read as … — check this’), verified in the browser. |
| 9.3b | Side-by-side original and extracted values, with manual correction before saving | ✅ | Uploaded photo shown beside the editable figures (PDF: filename + prompt); nothing saved until the customer confirms. |
| 9.3c | Duplicate bill detection | ✅ | Reading a bill already in history says so; history never stores it twice. |
| 9.3d | Retention explanation; optional redaction | ✅ | ‘What happens to my bill?’: sent only to read the figures, not stored or logged by us. In-browser redaction (BillRedactor): a photo opens first so the customer can drag black boxes over name, address and account number — or add a box and move/resize it with the keyboard. The boxes are painted into the pixels of the copy sent; the original never leaves the device, and the kept preview is the covered copy. Optional (can send as it is). PDFs can't be covered and say so — use a photo instead. |
| 9.3e | Never treat previous balance as current charges | ✅ | Separate ‘Balance brought forward’ field; amount due vs current charges explained; arrears note in A. |

## §10 Solar System Designer
| ID | Item | Status | Notes |
|---|---|---|---|
| 10.1a | Scenario table: clear day, average, overcast, lowest month, extended outage, high-use day | ✅ | Engine 1.13.0 designScenarios(): average, sunniest and cloudiest month from PVGIS for the chosen parish, overcast (assumed 20–40%) and high-use (assumed 1.3×) days labelled as assumptions, and an outage refill check. |
| 10.1b | Monthly generation vs consumption chart | ✅ | 12-month solar vs use bars with hover/focus tooltip, legend and a table view; PVGIS attribution. |
| 10.1c | "100% of consumption" qualified | ✅ | ‘100% of your use is on an average day’ callout with the cloudiest month and overcast figures. |
| 10.2 | Panels, inverter and battery explained separately, each saying what set its size | ✅ | ‘What set each size’: panels ← daily energy ÷ sun × losses; inverter ← peak W + 25%; battery ← night energy. |
| 10.3a | Essential / Balanced / Resilient configurations | ✅ | |
| 10.3b | Each configuration: equipment, production, grid dependence, backup, price range (verified prices only), savings, expansion, limits | ✅ | Equipment, yearly output, share still from JPS, backup kWh, price only from the approved price record (else ‘On survey’), saving only with the approved tariff, room to grow, limits. |
| 10.3c | Never "installation-ready" without technical review | ✅ | ‘Any system needs a site survey and a technical review before it’s ready to install.’ No ‘installation-ready’ wording anywhere. |

## §11 Rooftop Solar Estimator
| ID | Item | Status | Notes |
|---|---|---|---|
| 11.1a | Address search, map/satellite | ➖ | |
| 11.1b | Drop a pin; use my location (with permission) | ✅ | Locate button (browser permission; /solar now allows same-origin geolocation — it was blocked by the site header). Tapping where there's no outline drops a pin used for sun data. |
| 11.1c | Draw or edit a roof; split it into sections; exclude obstructions; enter dimensions by hand | ✅ | Edit outline (drag corners), add another drawn section, or enter measured rectangular sections (each with its own facing/pitch; PVGIS per direction, weighted). Equipment excluded by area. |
| 11.2 | Roof suitability questions (material, age, pitch, orientation, shading, tanks, solar heater, existing panels, nearby trees/buildings, structure, coastal), with unknown kept as unknown | ✅ | Age, shade, nearby trees/buildings, structure, coastal, plus material/condition, pitch, orientation and rooftop equipment. Answers set site-survey checks, never the kWh; Not sure stays Unknown. |
| 11.3a | Roof utilisation breakdown (total → obstructions → unsuitable → clearances → usable → capacity) | ✅ | Engine 1.14.0 roofUtilisation: total → equipment → faces away from sun → edge clearance → usable → panels that fit. |
| 11.3b | Panel layout that fits rectangles rather than dividing area | ✅ | fitPanels places whole panel rectangles inside the outline (portrait/landscape, offsets), flat-roof rows spaced for winter-noon sun; drawn on the map. |
| 11.4 | Confidence rating (Low / Moderate / Improved / Professionally verified) | ✅ | Low / Moderate / Improved from outline source, imagery, answers and unknowns; Professionally verified only after a survey. Badge shows what would raise it. Sent with the quote lead. |

## §12 Solar System Health Checker
| ID | Item | Status | Notes |
|---|---|---|---|
| 12.1 | Sun data for the area and period | ✅ | PVGIS typical output by parish, tilt and direction, plus NASA POWER satellite daily sunlight for the owner's own days (engine 1.23.0): the health check allows for a dull or bright spell, and says so when the feed can't be read. |
| 12.2 | CSV import of inverter production | ✅ | CSV import: finds date and PV columns by heading (overridable), Wh/kWh/MWh, day- or month-first dates (day-first when ambiguous, warned), several rows a day added, running totals converted on request. File stays in the browser. |
| 12.3 | Screenshot import | ✅ | Screenshot → /api/solar/production/read (same Claude path as bills; needs ANTHROPIC_API_KEY), daily view only, month asked when not shown, low-confidence values flagged; UI tested with the reader mocked. |
| 12.4 | Allow for downtime, export limits, full-battery curtailment and degradation | ✅ | Downtime: days under 5% of expected or ticked as off are set aside. Zero export + battery often full → curtailment. Panel age at 0.5%/yr. |
| 12.5 | Compare over 7, 30 and 90 days; seasonal vs persistent | ✅ | Last 7/30/90 days each against a PVGIS-based range; month-by-month vs typical; persistent needs the earlier 60 days low too; seasonal needs ≥2 low Nov–Feb months and ≥2 normal months. |
| 12.6 | Results: expected range, actual, performance ratio, deviation, explanations, next action, whether to inspect | ✅ | Expected range, actual, PR (PVGIS in-plane sunlight), deviation %, explanations, next action and Inspection: not needed / only if no change / recommended. |
| 12.7 | No fault diagnosis from a single day | ✅ | Under 7 usable days → 'Not enough days to judge'. The one-figure check is now a collapsed 'indication, not a diagnosis'. |

## §13 Financing
| ID | Item | Status | Notes |
|---|---|---|---|
| 13.0 | J$120,000 at 0% over 60 months is J$2,000 | ➖ | KE-001 test. |
| 13.1 | Solar + financing: bill now, bill after, loan payment, net difference | ✅ | Financing → 'Solar: is it worth it?': bill now, bill after solar, loan payment, what you pay while repaying and after, difference vs now. Opens automatically when arriving from the estimator with a saving. |
| 13.2a | Amortisation schedule | ✅ | Already built (M3m): year-by-year table plus monthly CSV. |
| 13.2b | Cash vs finance | ✅ | Engine 1.16.0 solarInvestment(): cash vs finance over N years — savings, cost, net, payback. |
| 13.2c | Sensitivity to electricity price changes | ✅ | Electricity price change −2/0/+3/+6% a year table, plus the visitor's own figure. |
| 13.2d | Battery replacement scenario, maintenance allowance | ✅ | Battery replacement (year + cost) and maintenance a year — only as entered; a warning says when none is included. |
| 13.2e | NPV, IRR, discounted payback | ✅ | NPV and discounted payback at the visitor's discount rate; IRR by bisection. |
| 13.2f | Exportable comparison report | ✅ | Download comparison CSV (summary + yearly rows + assumptions, marked estimate not lender terms) and Print/PDF. |
| 13.2g | Estimates kept apart from lender-approved terms | ➖ | Checked. |

## §14–15 EV vs Petrol and Charging at Home
| ID | Item | Status | Notes |
|---|---|---|---|
| 14.1 | One shared EV energy engine | ✅ | P0.4 |
| 14.2 | Vehicle kWh vs grid kWh shown separately | ✅ | |
| 14.3 | Charging losses the same in both tools | ✅ | |
| 14.4 | Standard weekly/monthly/annual conversion | ✅ | |
| 14.5 | Separate home and public charging efficiency | ✅ | |
| 14.6 | Hybrid comparison | ✅ | Optional hybrid L/100 km on /ev-costs: third bar, a line vs petrol and EV, and its own column in the distance and ownership tables. |
| 14.7 | Optional servicing, insurance, tyres and resale | ✅ | Purchase, servicing, insurance, tyres and resale per car — only as entered; blanks listed. |
| 14.8 | Annual-distance sensitivity | ✅ | Distance table at ½, ¾, 1, 1½ and 2 × your km (petrol / hybrid / EV / saving). |
| 14.9 | Multi-year ownership; energy savings vs ownership savings | ✅ | Engine 1.17.0 ownershipComparison(): N years; energy saving shown separately from ownership saving, which counts an item only when both cars have it. |
| 15.1 | Charging efficiency field; wall kWh and car kWh shown | ✅ | |
| 15.2 | Allow for other household load at the same time | ✅ | |
| 15.3 | Overnight hours available vs hours needed | ➖ | Exists; checked. |
| 15.4 | "Fast enough" kept apart from "electrically suitable"; say when an electrician is needed | ✅ | |
| 15.5 | Qualify "solar charging costs nothing" (equipment cost, surplus, export credit) | ✅ | |
| 15.6 | Solar-surplus charging scenario | ✅ | Share of home charging from solar surplus, valued at what the surplus would otherwise earn (0 without net billing); linked from /home-charging. |

## §16 My Garage
| ID | Item | Status | Notes |
|---|---|---|---|
| 16.1 | Catalogue covers Japanese, Chinese, European and other imports | 🟡 | 16 common Jamaican models were added in M3ai. |
| 16.2 | Vehicle fields: market of origin, trim, usable capacity, battery health, AC/DC limits, connector, standards, reserve | ✅ | M3av: market of origin (import note), usable capacity, battery health %, reserve % and comparison petrol car added; trim, AC/DC limits and both connectors already existed. Range-checked as typed, saved only in range. |
| 16.3 | EV ownership dashboard (monthly charging cost, cost/km, savings vs petrol, usable range, nearby compatible chargers, solar share) | ✅ | M3av: 'Your EV in numbers' on the garage card — charging a month (kWh + J$ at the last bill's average price), cost/km, saving vs petrol (approved pump price only), usable range (engine 1.18.0 usableRange), chargers in our registry that fit, share of a saved solar estimate. Missing inputs say what to add. |
| 16.4 | Charging history and battery-health trend | ⬜ | Phase 5. |
| 16.5 | Trip planner easy to find | ✅ | Nav entry. |

## §17 Jamaica Energy Map
| ID | Item | Status | Notes |
|---|---|---|---|
| 17.1 | Error never shown as "zero locations" | ✅ | KE-007 |
| 17.2 | Cached last-known list with date, warning and retry | ✅ | |
| 17.3 | List view that works without the map | ✅ | M3aw: 'List only' view on the energy map — no map script or tiles load; remembered in this browser, ?map=list links to it, and it's the default when the browser asks to save data. The registry list already had directions and details. |
| 17.4 | Fields: name, parish/address, coordinates, operator, connectors, AC/DC, speed, timestamped price, hours, access, payment, status, last verified, directions, reports | ➖ | Station pages (M3e); checked. |
| 17.5 | States: verified working, reported working, temporarily unavailable, permanently closed, unknown, data service unavailable | 🟡 | Added 'data service unavailable'; 'permanently closed' already exists as Closed; the three public charger states stay (owner decision M2i). |
| 17.6 | Future layers (installers, battery suppliers, emergency charging, recycling) | ⬜ | Phase 5, only with verified coverage. |

## §18 Storm Ready
| ID | Item | Status | Notes |
|---|---|---|---|
| 18.1 | Backup result checks five things separately: energy, running load, motor start, reserve, schedule | ✅ | M3aw: engine 1.19.0 outageChecks() — stored energy, running output, motor start, reserve untouched, schedule achievable, each with its own status and reason. 'Enough energy but it can't run everything' shows as a red banner. Optional start-up watts for motor devices make the motor check usable from the quick list. |
| 18.2a | Outage scenarios: evening, 12 h, 24 h, 3 days, 7 days, custom | ✅ | M3aw: evening (5 h), 12 h, 24 h, 3 days, 7 days and custom hours/days; remembered. |
| 18.2b | Priority plan (critical / high / moderate / optional), set by the user; medical equipment prompts guidance | ✅ | M3aw: per-device priority (critical/high/moderate/optional) set by the visitor, suggestion from the name only; cumulative tier table with fits yes/only just/no and devices the output can't run. Medical equipment (ticked, or named) shows professional/emergency planning guidance. |
| 18.3 | Offline preparedness pack (saved equipment, runtimes, checklist, official contacts, timestamped shelters, family plan, product instructions) | ✅ | M3ax: 'Download my pack' — one self-contained HTML file (no scripts) with saved equipment, backup plan and five checks, priority plan, checklist ticks, emergency contacts, family plan, last shelter list and storm update with retrieval times marked not live, safety guidance and a note to keep manuals. 'Keep this page available offline' caches /storm-ready and the hub pages; the service worker no longer answers /api/ from cache, so live data is live or fails to a labelled saved copy. |
| 18.4 | Storm mode: larger controls, no animation, low data, high contrast, official links | ✅ | M3ax: storm mode toggle (remembered, ?storm=1): black high-contrast screen, 48 px controls, larger text, no animation, maps and forecast cones not loaded, official warning links + 119/110 call buttons + saved plans first, offline pack moved to the top. |

## §19 Business and Farm Tools
| ID | Item | Status | Notes |
|---|---|---|---|
| 19.1a | Generator test (6 kW, 15 L → 10 h) | ➖ | KE-004 test. |
| 19.1b | Hours per day, outages per month, maintenance, oil and servicing, depreciation, annual cost | ✅ | M3ay: backup (outages a month × hours) or every day; servicing per running hour, other maintenance, wear = price ÷ life hours, annual total of what's entered with the rest listed as not included. |
| 19.1c | Variable load | ✅ | M3ay: load periods (kW × hours) through a run; each period's fuel read separately. |
| 19.1d | Compare with battery and hybrid | ✅ | M3ay: battery recharged from the grid (90% round trip, quote/life optional) and hybrid (generator only at its most fuel-efficient manual figure) side by side, columns blank where not entered. |
| 19.1e | Say where fuel use is interpolated or extrapolated | ✅ | M3ay: every fuel figure says read off the manual / interpolated between X% and Y% / below lowest (upper bound) / extrapolated above highest. |
| 19.2a | Fix the "0.14–0.14 kW" non-range | ✅ | M3ay: range now comes from PVGIS year-to-year SD of the least sunny month; with a datasheet efficiency and no SD it shows one 'about' figure, never X–X. |
| 19.2b | Don't claim the lowest month guarantees all year | ✅ | M3ay: 'least sunny month of an average year' plus a warning that a duller month, dirty panels or a falling water level can still leave you short. |
| 19.2c | Pumping hours, flow rate, static lift vs friction, seasonal water level, controller efficiency, storage, panel sizes, uncertainty | ✅ | M3ay: lift + friction + dry-season drop (friction left out is said), pumping hours → L/min the pump must deliver, controller efficiency, panel count for a chosen panel size, storage days → tank litres, range as above. |
| 19.3a | Guest business assessment before sign-in | ✅ | P1.2 |
| 19.3b | Revenue per hour, % disrupted, gross margin, spoilage, idle labour, recovery time, restart cost, recoverable sales, existing backup | ✅ | |
| 19.3c | Presets: restaurant, supermarket, barbershop, salon, pharmacy, office, farm, cold storage, retail, guesthouse | ✅ | Inputs only, labelled as starting points. |
| 19.3d | Revenue at risk vs actual economic loss | ✅ | Revenue at risk and economic loss shown separately; margin unknown → lost profit shown as unknown, not guessed. |

## §20 Guides
| ID | Item | Status | Notes |
|---|---|---|---|
| 20.1 | Going Solar becomes an interactive pathway (fundamentals, specs, kW vs kWh, system types, batteries, quotes, installer questions, inspection, warranty, maintenance, hurricanes, misconceptions), each with an example, a diagram, a short check and an action | ✅ | 12-lesson pathway on /guides/going-solar: summary, worked example, diagram, quiz with feedback, personal action (estimate/bill/backup); progress saved on device. |
| 20.2a | Net billing: dated source register and official links | ✅ | Sources and review register on /net-billing: 5 official sources, last-checked shown as Not yet recorded until the team checks them. |
| 20.2b | Document checklist and progress tracker with reminders | ✅ | 8-item document checklist, follow-up date per step with due/overdue banner and calendar (.ics) download. |
| 20.2c | Export-credit illustration from verified rates only | ✅ | Uses the admin-approved export credit (new optional tariff field) or the visitor's own figure, labelled as theirs; home saving from the approved tariff; self-use capped at household use. Owner: enter the credit once known. |
| 20.2d | Review owner and schedule shown | ✅ | Owner: energy services team, every 3 months; last review shown as not yet recorded. Owner: confirm and record first review. |

## §21 Installers and booking
| ID | Item | Status | Notes |
|---|---|---|---|
| 21.1 | Installer profile fields (areas, qualifications, licence, verification date, services, specialisms, partnerships, portfolio, contact, feedback, availability) | ✅ | Licence, verification date, areas, services, contact already existed; added qualifications (shown as stated, not checked), specialisms, partnerships, portfolio link, availability (date-stamped, shown only for 60 days). No star ratings until there's checked feedback — page says so. |
| 21.2 | Honest empty state plus an enquiry form | ✅ | |
| 21.3 | Booking: service, parish, property type, date, window, contact preference, saved assessment, confirmation | ✅ | Property type and confirm-by added to the booking form. |
| 21.4 | Reschedule, cancel and reminders | ✅ | Private manage link per booking (/book/manage/<token>): move to another open window (capacity-checked), cancel with reason, .ics with day-before and 2-hour reminders; changes close the day before. Day-before reminder job e-mails (and WhatsApp with opt-in + template). Team is e-mailed on every change; admin list shows moved/cancelled/reminded. |
| 21.5 | Callback request when availability fails | ✅ | P0.3 |

## §22 Assistant (Jordyn)
| ID | Item | Status | Notes |
|---|---|---|---|
| 22.1 | Uses the same product, inventory and calculation services as the site (tools) | ✅ | Tools: search_products reads the live shop (getShopProducts: DB price/sale/stock), backup_runtime_check runs the energy engine (runtime, continuous and surge checks), my_orders reads the signed-in customer's orders. The static catalogue was removed from the prompt. |
| 22.2 | Never invents availability, tariffs, specs or results | ✅ | Prompt: never invent prices, stock, specs, tariffs, availability or results; unlisted specs stay unknown, unconfirmed stock is labelled. The no-key fallback no longer quotes stored prices. |
| 22.3 | Asks for appliance and battery specs before answering "will it run my fridge" | ✅ | Runtime tool returns what to ask (label watts, start-up watts for motors, capacity, continuous output) instead of an answer; checks are reported before hours, which are given as a range. |
| 22.4 | Authorised order status, support requests, warranty, human handover | ✅ | Order status only via my_orders for the signed-in account (guests go to /track); request_human saves a Lead after the customer gives name and phone and agrees; warranty and faults are offered a person. |
| 22.5 | Discoverability and positioning | ➖ | Covered by 4.5 (placement, ✅) and the nav/footer links. |

## §23 UI/UX and visual design
| ID | Item | Status | Notes |
|---|---|---|---|
| 23.1 | Keep the identity | ➖ | |
| 23.2 | Distinct styles for inputs, results, assumptions, explanations, warnings and actions (proposed palette, contrast-tested) | ✅ | Calculator kit: app/_design-system/calc-kit.css + components/calc/CalcKit.tsx. One role per kind of content, each with its own eyebrow word and icon (never colour alone): Your figures (neutral), What we worked out (green, live region), What this means (blue), How reliable (word + icon), Check this (amber), What we assumed (grey, dashed), Next steps, actions (44px buttons). Contrast on #111e1a with tints: text 12.6:1+, muted 6.7:1, accents 6.5–8.3:1, borders 3.2:1+. |
| 23.3 | Optional light mode: dark / light / system | ✅ | Whole site. Choice in the footer on every page and in Hub → Settings: Default (each page as designed — the identity, §23.1), Light, Dark, Match my device. Saved on the device (localStorage ke-theme-v1); set before first paint by an inline script (lib/theme.ts), kept in step by ThemeController; /admin keeps its own toggle. Dark-design pages use theme tokens (data-ke-mode: --ke-dark-*, --ke-fg-rgb, --ke-text-rgb, accent/tone tokens; low-opacity text floored at 66% in light). Shop, cart, checkout, product, legal, track and hub use the semantic tokens (data-theme), with literal whites moved to --color-surface/--color-page. Photo and video heroes stay dark in every mode. axe colour contrast: 41 public pages × Default/Light/Dark at 1280, 14 pages Light/Dark at 390, 9 signed-in hub pages × 3 modes — 0 failures (also fixed pre-existing ones: product stat band, hub sidebar, muted grey #5f6b66). |
| 23.4 | Standard calculator layout (intro → inputs → advanced → results → meaning → reliability → next steps → actions); results beside inputs on desktop; collapsible live summary on mobile | ✅ | CalcLayout (intro → inputs → advanced → results → meaning → reliability → warnings → assumptions → detail → next steps → actions). Desktop ≥1000px: results column beside the inputs, sticky. Phones: collapsible live summary pinned above the bottom nav; a focused field is scrolled clear of it (WCAG 2.4.11). Reliability (lib/energy/reliability.ts) says where every input came from (entered / published price / assumed) — no invented confidence score. On the kit (21 Dec): /ev-costs, generator, pump, home charging, net-billing export credit, bill explainer and the storm-ready backup runtime; checked side-by-side on desktop and with the live summary on phones, dark and light, axe clean. Deliberately kept on their own layouts: the solar estimator (map-led, step-by-step roof drawing), My Energy (a saved-profile manager, not a single calculation), the loan calculator (stepped accordion inside the financing page) and the trip planner (map-led) — each already has the same results parts (workings, warnings, failure states). |
| 23.5a | WCAG 2.2 AA target: keyboard, focus, contrast, labels, live result announcements, reduced motion, touch targets, zoom, non-colour status, map alternatives | 🟡 | axe-core 4.10 (WCAG 2.0/2.1/2.2 A+AA) on 30 pages at 1280 and 390 px: 0 violations (was 7 rules, 60+ page-views). Fixes: brand green-600 darkened to #55811d (white text 4.62:1); cookie banner solid with readable text and 40px buttons; links in body text underlined; global :focus-visible outline; ARIA fixes (storm-ready table cells, progressbar, product card no nested controls, focusable scroll table); solar map zoom moved clear of attribution. Live regions on results, reduced-motion CSS, no zoom lock and the map list view were already in place. Still owed: a manual keyboard and screen-reader walkthrough by a person. |
| 23.5b | Homepage reveal sections visible if scripts fail or motion is off | ✅ | Reveal hides content only once JS runs (html.ke-js) plus a 3s failsafe; checked with JS off: opacity 1. |

## §24 Reliability and architecture
| ID | Item | Status | Notes |
|---|---|---|---|
| 24.1 | Centralise electricity cost, charging efficiency, calendar conversions, appliance energy, usable battery, runtime, solar, finance, units, tariffs, product performance | ✅ | All energy maths runs through lib/energy/engine (365.25-day year, DAYS_PER_MONTH; one EV method since P0.4). Searched for hand-rolled calendar maths: the only remaining 30.44-day months are account-age labels, not energy figures. |
| 24.2 | "How this was worked out" panel on each result (sources, assumed vs supplied, version, date) | ✅ | One shared panel (CalcWorkings + lib/energy/workings.ts), collapsed under every main result: Method (the steps, in words, as the engine does them); Figures used grouped You entered / From published records / Assumed, each with its value; Sources (record name, publisher, read/approved/in-force date, link); the engine's assumptions; calculator version and the date worked out (Jamaica time); 'Copy these workings' as plain text. Prefilled defaults left untouched are listed as assumed, not as the visitor's. On /ev-costs (+ ownership), generator, solar pump, outage cost, home charging, storm-ready runtime, loan calculator, solar worth-it, solar estimator, solar designer, bill explainer, net-billing export credit, trip planner, My Energy scenarios, solar production health. My Energy dashboard tiles already had their own. The station-page charge estimate stays a one-line figure (it shows its kWh and rate inline). Browser-checked 10 pages in dark and light: axe 0 violations inside the panel, no hydration errors. tests/workings.test.ts. |
| 24.3 | Loading / success / empty / stale / failed / offline / partial states on every integration | ✅ | One shared vocabulary (lib/net/loadState.ts + components/net/LoadNotice.tsx + load-states.css): loading · empty · failed (offline / slow / service down / too many requests / not switched on / signed out / not found / our error — each said in words, never the browser's 'Failed to fetch') · offline · stale · partial, with 'Try again' wherever it can help. Root cause fixed: a failed load of approved reference data used to read as 'nothing approved yet' — useActiveRecord / new useRecords now report failed vs none. Partial: EV costs and the solar designer say which published figures didn't load and what that leaves blank; the rest still works. Stale: approved records past a review window (pump prices 14 days, lender offers 90, operator prices 120, installed prices 180, tariffs 365 — lib/refdata/freshness.ts) say when they were last checked. Applied to: EV costs, generator, garage EV dashboard, home charging, solar estimator (tariff, prices, PVGIS), solar designer + its month rows, bill explainer, net-billing export credit, loan calculator, solar pump, production health, storm watch + cone, trip planner, bill reader, vehicle EPA/VIN lookups, booking calendar (offline wording), assistant (offline reply), hub devices, notifications, order tracking (only a 404 is 'not found'), and the five storm-prep pages (devices that didn't load are left out of the readiness score instead of counting as 0). Site-wide offline / back-online banner. Already had these states: energy map (live / last-known / browser copy / failed), storm watch saved copy, shelters, booking, My Energy sync. Browser-checked with blocked APIs, an old price record and offline mode: 10 public cases × dark/light and 5 hub/track cases × default/dark/light — every state appears, axe 0 violations, no page errors. tests/loadState.test.ts. |

## §25 Regression tests (KE-001 to KE-025)
| ID | Test | Status |
|---|---|---|
| KE-001 | J$120,000 loan, 0%, 60 months → J$2,000 | ✅ |
| KE-002 | 300 kWh over 30 days → 10 kWh a day | ✅ |
| KE-003 | J$15,000 for 300 kWh → J$50/kWh | ✅ |
| KE-004 | 6 kW generator, half-load figures → 10 h from 15 L | ✅ |
| KE-005 | Same EV inputs in both calculators → same cost | ✅ |
| KE-006 | All 14 parishes at checkout | ✅ |
| KE-007 | Failed station request ≠ zero stations | ✅ |
| KE-008 | Failed booking load → working callback | ✅ |
| KE-009 | Failed installer load → fallback and retry | ✅ |
| KE-010 | Category prices match inventory | ✅ |
| KE-011 | Variant change → right price, stock and specs | ✅ | M3bi: bug found and fixed — checkout refused every size option. Base size = the product's live price, sale and stock; other sizes keep their own price, stock unknown (never borrowed); spec swaps only the capacity. Test + real orders in the browser. |
| KE-012 | Battery with too little output → unsupported-load warning | ✅ |
| KE-013 | Battery with too little surge → motor warning | ✅ |
| KE-014 | Missing tariff → no invented official cost | ✅ |
| KE-015 | Negative consumption rejected with an explanation | ✅ |
| KE-016 | Zero efficiency rejected | ✅ |
| KE-017 | Reversed billing dates → clear error | ✅ |
| KE-018 | Stale weather data → timestamp and warning | ✅ | M3bi: each NHC update shows its age; over 7 h a warning to check the advisory (NHC updates every 3–6 h); old cone and saved copies say so too. Test + browser (dark/light). |
| KE-019 | Offline → saved preparation info still opens | ✅ | M3ax: browser test — offline (context.setOffline) reload of /storm-ready opens from the cache with the saved backup plan, and storms/shelters show as saved copies with their time. |
| KE-020 | Mobile assistant open/closed → no covered controls | ✅ | Browser-checked: launcher above bar, hidden while typing, no page errors. |
| KE-021 | Guest signs in → profiles merge without duplicates | ✅ | M3bi: bug found and fixed — guest orders never reached the account. Re-assigned (never copied) at sign-in for a verified customer e-mail; energy profile merge de-duplicates. Tests + browser (guest order appears in the hub after sign-in). |
| KE-022 | Product goes out of stock → cart revalidates before purchase | ✅ | M3bi: bug found and fixed — the cart never re-checked and card payments had no stock check. Cart and checkout re-check prices and stock, explain each change and fix them in one tap; stock checked before any card is charged. Test + browser. |
| KE-023 | Solar exceeds demand → surplus and self-use separated | ✅ | M3bi (engine 1.21.0): direct use, battery give-back and surplus kept apart; surplus shown as 'Left over', never a saving. Test + browser. |
| KE-024 | Empty battery → zero runtime | ✅ |
| KE-025 | Export matches visible results | ✅ | M3bi: loan and cash-vs-finance CSVs built from the same helpers as the visible tables (now with headline figures, totals and the price-change table); copy-workings carries every figure. Test + browser (downloaded CSV = page). |
| KE-CI | CI fails the deploy when a critical test fails | ✅ | M3bi: GitHub Actions runs the type check and every test on each PR and push to main; Vercel's build runs the tests first (vercel-build), so a failing test stops the deploy. Owner: make 'CI / checks' a required status in branch protection, and confirm Vercel's Build Command isn't overridden. 21 Dec: the first preview builds with vercel-build failed because Vercel's build has the production settings (Upstash, WhatsApp, site URL…) and several tests assumed they were absent; tests/setup/isolateEnv.ts now clears every setting the app reads before any test loads (so tests can never touch a real service), and tests/envIsolation.test.ts fails if app code reads a new variable that isn't cleared. |

## §26 Business intelligence and CRM
| ID | Item | Status | Notes |
|---|---|---|---|
| 26.1 | Journeys: solar assessment → report/consultation; backup → product suggestions; EV → charging assessment; unavailable product → stock alert; business → consultation; financing → proposal help; storm → seasonal reminder; purchase → setup guide | 🟡 | Seven of eight in place: solar assessment → report and quote (existing); backup runtime → Find My Power and 'book an assessment' (new next steps); EV costs → home-charging planner (existing); unavailable product → back-in-stock alert (existing); business tools → consultation (existing); loan calculator → 'taking this to a lender?' written quote via the designer or an assessment (new); storm → hurricane-season reminder, opt-in only (new: one email 20–31 May, off by default, switch on /storm-ready and in Hub → Settings, suppression list respected, once per season). 🔒 Purchase → setup guide needs per-product setup content or manufacturer manuals from the owner — not written from guesses. |
| 26.2 | Zoho One integration | 🔒 | Needs the owner's Zoho account and API access. |
| 26.3 | KPI events (calculator completion, finder completion, recommendation clicks, assessment → enquiry, checkout failures) | ✅ | Via the existing GA4 (only after cookie consent, only on production): calculator_complete (once per tool per page load, fired when 'How this was worked out' first appears — every calculator), finder_complete (Find My Power result, number of picks), recommendation_click (Find My Power picks/accessories/alternatives, My Energy product matches), generate_lead (home-charging survey, solar estimate quote, solar design quote, booking, Find My Power email), checkout_failure (stage + coarse reason: rejected / stock / rate_limited / auth / server / network / cart_changed). Names and ids only — never contact details, typed figures or server messages. Owner: mark generate_lead and checkout_failure as key events in GA4 to see them in reports. |

## §27–28 Roadmap phases and strategy
| ID | Item | Status | Notes |
|---|---|---|---|
| 27.1 | Phase 1: stabilisation | 🟡 | All P0 code and all 26 KE regression tests (KE-001–025 + KE-CI) done and running in CI before every deploy. Left: 🔒 P0.6 — the owner approving the entered JPS tariff record. |
| 27.2 | Phase 2: accuracy and integration | 🟡 | Engine version history, workings and reliability on every result, live PVGIS sun data, approved price records, cart revalidation, integration states. Left (all need verified data 🔒): P1.3 / 3.3e port and simultaneous-charging specs, 5.1a power-station Wh/output filters, 12.1 day-by-day weather source. |
| 27.3 | Phase 3: customer experience | 🟡 | §23 layout, accessibility (axe clean on 30 pages, both themes), light/dark mode, failure states, My Energy, storm mode and offline pack done. Left: 23.5a manual screen-reader pass (needs a person with NVDA/VoiceOver). |
| 27.4 | Phase 4: commercialisation (reports, CRM, quotes, assistant, solar investment, business assessments, analytics, follow-up) | 🟡 | Solar report, quotes and project tracker, admin quote builder, assistant that uses site tools, solar worth, business checkup and outage cost, KPI events (26.3), follow-on journeys (26.1). Left: 🔒 per-product setup guides for the purchase follow-up. |
| 27.5 | Phase 5: expansion (forecasting, bigger databases, offline, monitoring, installer ecosystem, business energy management, interactive learning) | 🟡 | Done early: offline storm pack, production health check (monitoring). Not started by design (Phase 5, only with verified coverage/data): 16.4 charging history, 17.6 map layers, bigger vehicle database (16.1), forecasting, installer ecosystem, business energy management. |
| 28.1 | Three pillars (Shop · Intelligence · Solutions) reflected in the nav and homepage | ✅ | |
| 28.2 | Long-term journey linked end to end (bill → profile → savings → compare → solar/backup → financing → assessment → purchase → monitoring) | ✅ | Linked end to end: bill explainer → My Energy (appliance list) → savings (solar estimator / net billing) → compare (designer Essential/Balanced/Resilient, saved loan options) → solar designer / backup runtime → financing (loan + solar worth) → assessment (quote request / booking, new lender-quote prompt) → purchase (hub project, quote accept) → monitoring (new: switched-on and handed-over projects point to the production health check). |

---

## Owner actions (can't be done from code)
1. Run `prisma/sql/energy-platform-pr48.sql` on the database the preview uses (and on production before these features go live). This alone restores the map, bookings and installer directory.
2. Approve the current JPS residential tariff in Admin → Reference data.
3. Enter or confirm the verified specs for each power station and power bank (capacity in Wh, outputs, ports, warranty). Blank fields stay "not yet confirmed".
4. Add services (and their capacity) in Admin → Bookings so `/book` has something to offer.
5. Knutsford Express branches you want offered at checkout, and the free-delivery threshold, if any.
6. Zoho One API access, when the CRM integration starts.
