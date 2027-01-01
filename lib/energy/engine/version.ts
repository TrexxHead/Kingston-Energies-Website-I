/**
 * Bump on ANY change to a formula, a default assumption, or an uncertainty
 * policy. Saved calculation runs keep the version they were produced with,
 * so a report sent to a customer can always be explained later.
 *
 * Changelog
 * 1.0.0 (2026-10-12) — initial shared engine: loads, cooling, battery
 *   runtime, continuous/surge checks, bill period comparison, tariff
 *   marginal vs average cost, scenario aggregation.
 * 1.1.0 (2026-10-14) — rooftop solar: footprint area, roof sizing with
 *   stated usable-share and module assumptions, production from PVGIS
 *   specific yield (±1 SD range), marginal-rate savings with a daytime-use
 *   bound; export credit not valued. Default usable roof share 45% flat /
 *   40% pitched; system sized to the household's use, capped by the roof.
 * 1.2.0 (2026-10-14) — EV vs petrol energy cost: home charging priced as
 *   the added cost on the household bill at an approved tariff (or the
 *   visitor's price), public charging at an operator price, charging losses
 *   10% home / 5% public, simple payback on a purchase premium.
 * 1.3.0 (2026-10-14) — loan repayment for energy purchases: amortising
 *   monthly payments at annual rate ÷ 12, financed fees, net monthly effect
 *   and break-even month against a constant bill saving. Generator fuel use
 *   from manual figures (linear between points, floored below the lowest,
 *   single figure only within ±10 points of load). Solar water-pump sizing:
 *   ρgVH ÷ wire-to-water efficiency (assumed 30/40/50% without a datasheet)
 *   against the worst month's PVGIS yield. EV trip energy (driver's
 *   kWh/100 km; hills m·g·h at 85% drivetrain efficiency, 60% regen, only
 *   with vehicle mass) and charge stops at the last charger before a
 *   shortfall (80%, raised to 100% if needed).
 * 1.4.0 (2026-10-16) — solar roof type 'zinc' (corrugated metal) added; it
 *   uses the sloped-roof defaults (40% usable, panels follow the roof
 *   slope, default 20° until the visitor enters the pitch).
 * 1.5.0 (2026-10-16) — detailed loan: fees (upfront / financed / monthly /
 *   yearly, flat or % of the loan), life insurance on the balance,
 *   interest-only months, extra payments, rate-rise check, schedule, and an
 *   APR-style true yearly cost (IRR of all cashflows).
 * 1.6.0 (2026-10-17) — installed solar price range from an approved price
 *   record (J$/kWp low–high, smallest job, battery J$/kWh) and a simple
 *   payback range (price ÷ yearly saving, before financing).
 * 1.7.0 (2026-10-18) — charging session: energy to battery and drawn (90%
 *   efficiency), rate = lower of charger and car, time from full rate to
 *   half rate, cost at the price now plus session fee; vehicle-to-load
 *   backup runtime (vehicleBackup); home charging options (volts × amps,
 *   80% continuous, hours per day vs the overnight window).
 * 1.8.0 (2026-10-18) — solar + battery: midday surplus stored up to the
 *   battery size and returned in the evening at 90% round trip; suggested
 *   size = average day's shiftable energy; covered share feeds savings.
 * 1.9.0 (2026-11-25) — whole-system design from household use (owner's PV
 *   course notebook, corrections C02/C03/C21 applied): loss-chain derate
 *   (0.779 direct; stored share × 0.90), array = daily Wh ÷ (PSH × derate)
 *   (off-grid +20%), panels = ⌈array ÷ panel W⌉, inverter ≥ 1.25 × peak
 *   (grid-tied: array ÷ 1.2), surge ≤ 2 × rating, battery nameplate =
 *   energy × autonomy ÷ (DoD × efficiency), battery DC current = inverter W ÷
 *   (V × 0.943), bill cross-check ±15%; performance ratio check (0.75).
 * 1.10.0 (2026-12-18) — one calendar (365.25-day year, month = year ÷ 12,
 *   52.18 weeks) for every tool; drivingEnergy() is the single distance →
 *   car kWh → metered kWh path (home 90% / public 95% efficiency, either
 *   overridable) and homeChargingCost() the single home-charging price, so
 *   /ev-costs and /home-charging agree (audit KE-005). Solar battery and
 *   system-design monthly figures use the same month length.
 * 1.11.0 (2026-12-18) — business outage cost (businessOutageCost): revenue
 *   at risk = revenue/hour × disrupted share × (1 − backup cover) × (outage
 *   + recovery hours); lost sales net of the share made up later; loss =
 *   lost sales × gross margin + idle wages + spoilage + restart. No margin →
 *   revenue at risk only. Replaces the legacy 0.35–0.7 × revenue heuristic
 *   on the public business page.
 * 1.12.0 (2026-12-18) — bill reconciliation (explainUsage): equipment
 *   energy vs the billed kWh per day, with the unexplained share reported
 *   as unexplained (never assigned to an appliance), a ±10% "matches" band
 *   and the largest contributors as shares of the BILLED energy.
 * 1.13.0 (2026-12-18) — solar design scenarios and configurations:
 *   coverDay() (daytime use met directly, night use only via the battery
 *   at the battery-path factor), designScenarios() for average / sunniest /
 *   cloudiest month from PVGIS monthly yield, overcast (assumed 20–40% of
 *   an average day) and high-use (assumed 1.3× use) days, and an extended
 *   outage refill check; designTiers() Essential / Balanced / Resilient.
 * 1.14.0 (2026-12-18) — rooftop utilisation and layout: total → equipment
 *   (typical footprints + 0.5 m access each) → faces away from the sun
 *   (gable/hip roofs assumed half) → 0.6 m edge clearance → usable; whole
 *   panel rectangles (1.52:1, ~1.72 × 1.13 m) placed inside the outline in
 *   rows along the longest side, flat-roof rows spaced for no shading at
 *   winter-solstice noon; equipment displaces panels by area. Measured
 *   rectangular sections. Roof suitability checks and a confidence rating
 *   (Low / Moderate / Improved; Professionally verified only after a
 *   survey). Sections facing different ways combine PVGIS yields weighted
 *   by area. The "usable roof %" override keeps the 1.1.0 area method.
 * 1.15.0 (2026-12-18) — solar health from daily production: expected
 *   per day = kWp × PVGIS typical month ÷ days × (1 − 0.5%/yr ageing);
 *   days under 5% of expected set aside as downtime; 7/30/90-day ranges
 *   ±2 × PVGIS year-to-year monthly spread (8% assumed if absent), widened
 *   by √(30.4 ÷ days); PR = kWh ÷ (kWp × PVGIS in-plane sunlight); no
 *   verdict under 7 usable days; persistent only when the 60 days before
 *   the last 30 were low too; seasonal only with ≥2 low Nov–Feb months and
 *   ≥2 normal months outside them; zero export + full battery → curtailed.
 * 1.16.0 (2026-12-18) — solar as an investment: yearly saving = monthly
 *   saving × 12 × (1 + price change)^(y−1) × (1 − 0.5% ageing)^(y−1); cash
 *   (price at year 0) vs finance (deposit + upfront fees at year 0, loan
 *   outgoings by year); maintenance and battery replacement only as
 *   entered; payback, discounted payback and NPV at the visitor's discount
 *   rate; IRR by bisection; sensitivity at −2/0/+3/+6% a year.
 * 1.17.0 (2026-12-18) — EV comparison extras: optional hybrid (L/100 km
 *   at the same pump price); solar-surplus share of home charging valued
 *   at what the surplus would otherwise earn (0 without net billing);
 *   ownershipComparison() over N years — servicing, insurance, tyres,
 *   purchase and resale only as entered, and a saving counts an item only
 *   when it's entered for both cars, so energy and ownership savings stay
 *   apart.
 * 1.18.0 (2026-12-18) — usableRange(): owner's range from usable capacity
 *   (nominal size as a stated fallback) × entered battery health × (1 −
 *   reserve) ÷ energy use; health not entered is assumed as new and said.
 * 1.19.0 (2026-12-18) — outage planning: outageChecks() keeps five checks
 *   apart (stored energy, running output, motor start, reserve untouched,
 *   schedule achievable); outage energy spreads daily use over the outage,
 *   and for outages under a day the high case puts the day's use inside it
 *   (capped by running W × hours). Reserve below 10% is flagged (policy).
 *   priorityPlan() adds tiers critical → optional with cumulative energy
 *   and fits yes / only just / no. Presets: evening 5 h, 12 h, 24 h, 3 d, 7 d.
 * 1.20.0 (2026-12-18) — generator: generatorFuel() reports how fuel use
 *   was read (at a manual figure, interpolated, below lowest, extrapolated
 *   above highest); generatorAnnual() — load steps through a run, runs a
 *   year, fuel + servicing (per running hour) + maintenance + wear (price ÷
 *   life hours) only as entered; battery (grid recharge at the 90% round
 *   trip) and hybrid (generator at its most fuel-efficient manual figure)
 *   comparison. Solar pump: head = lift + friction + dry-season drop; range
 *   from the worst month's PVGIS year-to-year SD (no fake range from one
 *   efficiency); flow rate, panel count, storage; "average year", not "all
 *   year".
 * 1.21.0 (2026-12-21) — solar surplus kept apart from self-use (audit
 *   KE-023): coverDay() reports what the home uses straight from the panels,
 *   what the battery gives back, and the surplus left over (exported or
 *   throttled — never a saving); estimateSavings() adds the kWh used while
 *   the sun is up and the surplus at that daytime share. Formulas for share
 *   covered and savings unchanged.
 * 1.22.0 (2026-12-21) — time of use from the appliance list (audit §8.3):
 *   timeOfUseSplit() splits daily energy into sun-up and after-dark parts
 *   (day = all sun-up, evening/night = after dark, all day = 50% sun-up);
 *   offered only when ≥60% of the energy has a time set, untagged appliances
 *   assumed to follow the same split. The solar designer and estimator offer
 *   it in place of their default night/daytime share; nothing changes until
 *   the visitor applies it.
 * 1.23.0 (2026-12-23) — solar health allows for each day's weather:
 *   expected output for a day = typical × (that day's sunlight ÷ the usual
 *   for its month), from NASA POWER, for the days it has published; other
 *   days still use the typical. The expected range is unchanged (kept wide:
 *   satellite sunlight is itself uncertain). A low week whose weather is
 *   accounted for is no longer put down to weather.
 * 1.24.0 (2026-12-24) — a second solar source: when PVGIS is down, panel
 *   output comes from NASA POWER's 25-year average sunlight turned onto the
 *   panel (engine/panelSun.ts). It gives no year-to-year spread, so the
 *   stated ±10% (yearly) and 8% (monthly) ranges apply. PVGIS results are
 *   unchanged and always preferred.
 * 1.25.0 (2026-12-31) — many bills at once: analyseBills() totals a set of
 *   bills, splits what changed between any two of them (compareBills,
 *   unchanged), and reports missing months, overlaps, estimated readings and
 *   bills ≥30% from the median daily use. A yearly total needs bills covering
 *   ≥335 days of the last year; hot/cool months are compared only with three
 *   bills in each. "Beat your best" is a scenario at the latest bill's price.
 * 1.26.0 (2026-12-31) — roof layout follows the real building: a sloped roof
 *   is split at a ridge and only the sunnier face takes panels, with their
 *   length foreshortened by the pitch; flat-roof rows sit square to the
 *   building on the side nearest south (no longer always due south), and
 *   yields are asked for in that direction, to the nearest 5°. Tanks and other
 *   items have a place on the roof: panels keep 0.5 m clear of them and
 *   avoid spots they shade in 10% or more of nine checks (three days, three
 *   hours each). Bills: months from the JPS app are marked, allow 14 days
 *   either side when looking for gaps, and never replace a real bill.
 * 1.27.0 (2026-12-31) — roofs of any layout: each section has its own type,
 *   number of slopes (one, two, four), direction, pitch and level, and can
 *   take panels on every slope. Shade from neighbours, trees, higher parts of
 *   the home and rooftop items now comes off the output: a panel touched by a
 *   shadow counts as making nothing at that hour, weighted by how squarely
 *   the sun hits it, one day a month. Hills are already in PVGIS yields (asked
 *   for to about 100 m instead of 1 km); with the stand-in sun data the hill
 *   horizon is taken off the same way. Yields are weighted by the panels used.
 * 1.28.0 (2026-12-31) — feasible roof layouts: a 0.9 m path after every
 *   4.7 m of panels up the roof and 12 m along it, 0.6 m (was 0.5) kept
 *   round tanks and units, real sides for common panel sizes (350–720 W),
 *   parts of a roof left without panels, and no panels under a part that
 *   lies over another. With no bill to go by, the start is about 5 kWp and
 *   at most 60% of what fits, instead of a full roof. Sunny places on
 *   every face are used before shady ones.
 */
export const CALC_ENGINE_VERSION = '1.28.0'
