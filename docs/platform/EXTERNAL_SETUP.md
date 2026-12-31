# External services: what we need, and from whom

Nothing here has been set up or requested on anyone's behalf. Secrets go into Vercel / environment settings — **never** into chat, issues or commits.

## 1. Staging environment (needed now)

There is no hosted staging today. M1 was verified against a local Postgres 16 database and a production build (`next build && next start`) in the development container.

To get a shareable staging site:

| Item | Who | Steps |
|---|---|---|
| Separate Supabase project (`kingston-energies-staging`) | Owner | New project → copy pooled (6543, `?pgbouncer=true`) and direct (5432) strings. Never point staging at production data. |
| Vercel preview/staging environment | Owner | Vercel → Project → Settings → Environment Variables → set the staging values for the **Preview** environment (or create a `staging` branch with its own domain, e.g. `staging.kingstonenergies.com`). |
| Schema | Engineer | `DATABASE_URL=… DIRECT_URL=… npx prisma db push` against staging, then run `prisma/enable-rls.sql` in the staging SQL editor. |
| Separate Google keys for staging | Owner | See §2 — referrer restriction for the staging domain. |

## 1b. Database schema for PR #48 (new tables only)
Nothing existing is changed or removed: 21 new tables (energy profile, vehicles, catalogue evidence, Energy Map, bookings, installers, calculation runs, solar projects with their events and documents) plus one enum.
- **Production (schema = `main`)** — no terminal needed: Supabase → SQL Editor → New query → paste `prisma/sql/energy-platform-pr48.sql` → Run. One transaction: if anything fails, nothing is applied. Run it just before merging PR #48 (the merged site needs these tables). It also enables row level security on the new tables.
- **Preview / any database that already has some of these tables** — `npx prisma db push` (adds only what's missing), then `prisma/enable-rls.sql` in the SQL editor. To have Claude run it from a cloud session: add `DATABASE_URL` (pooled, port 6543) and `DIRECT_URL` (direct, port 5432) as environment variables in the cloud environment's settings, allow the Supabase host in its network access, and start a new session. Never paste connection strings into chat.
- Verified: the SQL applied to a database built from `main`'s schema leaves no difference from this branch's schema (`prisma migrate diff … --exit-code` = 0); a second run fails on the first statement and changes nothing.

## 1c. Sign-in: Google, Microsoft, e-mailed codes, passkeys
Each way of signing in appears only once it is set up, so nothing shows a button that fails. Put keys in Vercel → Settings → Environment Variables, never in chat, then redeploy.
- **Passkeys** — no account needed. Supabase → SQL Editor → paste `prisma/sql/passkeys.sql` → Run (adds one table; safe to run twice). A passkey belongs to the web address it was made on, so ones made on a preview don't work on the live site.
- **E-mailed codes** — `EMAIL_API_KEY` and `EMAIL_FROM` (Resend, also used for order e-mails). `EMAIL_FROM` must be on a domain verified in Resend.
- **Google** (free) — Google Cloud console → APIs & Services → OAuth consent screen (External, then Publish) → Credentials → OAuth client ID → Web application. Redirect address: `https://kingstonenergies.com/api/auth/callback/google`. Set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`.
- **Microsoft** (free) — entra.microsoft.com → App registrations → New registration → "Accounts in any organizational directory and personal Microsoft accounts". Redirect address (Web): `https://kingstonenergies.com/api/auth/callback/azure-ad`. Then Certificates & secrets → New client secret (note its expiry date; sign-in stops when it lapses). Set `MICROSOFT_CLIENT_ID`, `MICROSOFT_CLIENT_SECRET`. Also needs e-mail: Microsoft doesn't vouch for the address it sends, so the first sign-in is confirmed by a code.
- If the live site answers on `www.`, add the same redirect addresses with `www.` too.

## 2a. Kingston Energies map (self-hosted — no account needed)

The default tab on `/energy-map`. Nothing to sign up for and no keys: every file is served from this site (`public/maps/`).
- Data: Overture Maps Foundation (OpenStreetMap-derived roads, water, land use, places, buildings — ODbL; Overture places — CDLA-Permissive-2.0) and AWS Terrain Tiles for elevation. Attribution is shown on the map and must stay.
- Refreshing the data: `scripts/map-data/README.md` (a few minutes; bump the versioned file names in `lib/map/mapData.ts`).
- Missing roads/places can be added at openstreetmap.org from your own knowledge or site visits — **never copied from Google Maps** — and appear after the next data refresh.

## 2b. Public data feeds (no account, no key)
- **PVGIS** (EU JRC) — `/api/solar/yield`; **NHC CurrentStorms.json** (NOAA, public domain) — `/api/storm/active`. Both are called from the server and cached. Neither can be reached from the dev container, so after each deploy open `/solar` (tap a roof) and `/storm-ready` on the preview to confirm they answer. If PVGIS is down, NASA POWER averages stand in and the page names them; if both are down, or NHC is, the page says so. `PVGIS_BASE_URL` / `NHC_BASE_URL` exist only for local stand-ins; never set them in Vercel.

## 2c. Bookings, installers, WhatsApp (new tables + optional keys)
- **Schema:** this release adds `ServiceBooking` and `Installer`. Run `npx prisma db push` against staging, then production, before those pages are used (additive — no existing data changes).
- **Bookings:** Admin → Bookings → add services (name, how you quote the price, deposit J$), visits per morning/afternoon, closed days and deposit terms. Nothing is bookable until you do. Online deposits use the existing Fygaro settings (`FYGARO_LINK_URL`, `FYGARO_WEBHOOK_SECRET`); make one live test payment and check the webhook log, as noted in `lib/fygaro.ts`.
- **WhatsApp:** `NEXT_PUBLIC_WHATSAPP_NUMBER` (your WhatsApp Business number) shows “Chat on WhatsApp”. Automatic booking messages also need Meta WhatsApp Cloud API access — `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID` — and an approved template whose name goes in `WHATSAPP_TEMPLATE_BOOKING` (body with four variables: name, service, date/time, reference). Messages go only to customers who tick the opt-in. Optional day-before reminders use a second approved template named in `WHATSAPP_TEMPLATE_BOOKING_REMINDER` (same four variables); the daily `/api/cron/booking-reminders` job also e-mails customers who gave an address.

## 2d. Operator live status (OCPI) — after an agreement
- Once JPS Charge ’n Go / Evergo agree to share status, ask for **OCPI 2.2.1 Locations** access (a URL and a token). Put them in Vercel as `OCPI_FEEDS` = `[{"operator":"Evergo","url":"https://…/ocpi/2.2.1/locations","token":"…"}]` (operator name exactly as on our stations).
- For each station, enter the operator’s location id in Admin → Energy Map → station → “Operator location id”.
- Status is fetched live (≈1 min cache) and not stored. Check the agreement allows display on our site.
- **Live prices:** also ask for the **OCPI 2.2.1 Tariffs** module and add its URL to the same entry as `"tariffsUrl":"https://…/ocpi/2.2.1/tariffs"`. JMD tariffs then show on the map as “Live from <operator>’s system” (≈1 h cache), ahead of any price entered by hand. Tariffs that depend on charging power, energy or duration are left out and flagged.

## 2d-2. Price sheets (automatic price sync) — no account needed
- Make a Google Sheet with one tab per kind (fuel prices, public charging prices, lender offers, solar installed price, JPS fuel & IPP rate). Admin → Reference data → **Automatic price sync** → “Column headings for each tab” gives the header row to paste into each tab.
- Publish each tab: File → Share → **Publish to web** → choose the tab → **Comma-separated values (.csv)** → Publish. Paste each link into the panel and Save. Only `docs.google.com` / `googleusercontent.com` links are accepted.
- Every row needs `source_title` (where you read the price). The daily job runs at 6 am Jamaica time (Vercel Cron → `/api/cron/price-sync`, needs `CRON_SECRET`, already set for the other crons). **Sync now** runs it at once.
- Changed prices arrive as **drafts** to approve. Tick **auto-approve** only for a sheet you alone edit; auto-approved prices retire the version they replace.
- Note: anyone with the published link can read the sheet. Don’t put anything private in it.

## 2d-3. Bill photo reading (Anthropic)
- Uses the same `ANTHROPIC_API_KEY` as the chat assistant (set it for Preview too). Optional `BILL_READ_DAILY_CAP` (default 300 reads/day across the site) bounds cost.
- Several bills at once (`/bill-explainer?view=all`): run `prisma/sql/energy-bills.sql` in Supabase → SQL editor. Until then the breakdown works, but bills can’t be kept on an account and nothing is learned. Jordyn’s explanations use the same key; optional `BILL_BREAKDOWN_DAILY_CAP` (default 500 a day). Keeping the photo/PDF as well needs private file storage (§ file storage); without it only the figures are kept.
- Bill photos/PDFs are sent to Anthropic to be read. We store them only when a signed-in customer asks us to. Review Anthropic’s data-retention terms for your account.

## 2d-4. Roof photos and satellite views
- `/solar` can read the separate roofs in a customer’s own overhead photo. Same `ANTHROPIC_API_KEY`; optional `ROOF_READ_DAILY_CAP` (default 100 a day). The photo is sent only when the customer taps “Find roofs”, and we don’t keep it. Map and satellite screenshots are refused.
- **Check with Google before launch:** Google’s Maps Platform service terms (3.2.3) restrict tracing or digitizing building outlines from its satellite map. Customers drawing their roof over it may fall under that. Ask Google, or use Apple’s map (check its terms too) or customers’ own photos. This is a flag, not legal advice.
- Google’s Solar API has no coverage in Jamaica (coverage files of May 2026), so roof shapes can’t come from it.

## 2e. Road routing for the trip planner
- `/trip-planner` needs an OSRM-compatible routing server: `OSRM_BASE_URL`. Recommended: self-host OSRM on the Jamaica OpenStreetMap extract (small — a basic VPS is enough); the public OSRM demo server is not for production use. Until set, the page is unlisted and says planning isn’t on yet. When it’s live, add it to the footer and sitemap.

## 2f. Apple Maps satellite imagery (solar estimator) — recommended
Apple’s aerial imagery over Kingston is sharper and cleaner than Google’s, so the rooftop estimator uses it first when set up (Google stays as the fallback, and visitors can switch between them).
1. An **Apple Developer Program** membership (US$99/year) — developer.apple.com.
2. developer.apple.com/account → **Certificates, IDs & Profiles → Services → Maps → Configure → Tokens → (+)**. Token type **MapKit JS**, restriction **Domain**, validity **No expiration** (or a long period), websites: `kingstonenergies.com, www.kingstonenergies.com, *.vercel.app` (add the staging domain).
3. Vercel → Environment Variables (Production **and** Preview): `NEXT_PUBLIC_MAPKIT_TOKEN` = the token. Redeploy (it is read at build time).
- The token is meant to be public — its domain restriction is what protects it. MapKit JS includes a large free daily allowance; usage shows in the Maps dashboard.
- The site’s security policy already allows Apple’s map domains on `/solar` only.
- Labels, points of interest and rotation are off; the view is straight down and north-up, as panels are planned.

## 2. Google Maps Platform (Energy Map — M01, M04)

**Account**
1. Google Cloud project, e.g. `kingston-energies-maps`, owned by a company Google account (not a personal one).
2. **Billing account attached** — Maps Platform requires billing even within free usage caps. Use a company card. Set **budget alerts** (Billing → Budgets) at e.g. US$50 / $150 / $300. Alerts do *not* cap spending; the app enforces its own limits (`MAP_DISCOVER_DAILY_CAP`, per-IP rate limits).
3. Accept the Google Maps Platform Terms of Service for the project.

**Quickest start — Maps Embed API (free).** Enable *Maps Embed API*, create a key restricted to **Websites** (your domain, the Vercel preview domain `*-trexxheads-projects.vercel.app/*`) and **Maps Embed API** only, and set it as `NEXT_PUBLIC_GOOGLE_MAPS_EMBED_KEY` in Vercel (Preview first). Redeploy — `NEXT_PUBLIC_` values are read at build time. `/energy-map` then shows Google's own charging-station search for the island or chosen parish, plus a "Show map" for each verified station. It can't plot our markers, sync with the list or show live availability; those need the JavaScript and Places APIs below.

**APIs to enable for the full map** (APIs & Services → Library)
- Maps JavaScript API — interactive map.
- Places API (New) — user-initiated "Search this area" discovery, incl. `evChargeOptions`.
- Routes API — later, for trip planning (M07). Not needed yet.

**Credentials — two separate keys**

| Env var | Restrictions |
|---|---|
| `NEXT_PUBLIC_GOOGLE_MAPS_BROWSER_KEY` | Application restriction: **Websites** → `https://kingstonenergies.com/*`, `https://www.kingstonenergies.com/*`, the staging domain, `http://localhost:3000/*` (staging key only). API restriction: **Maps JavaScript API** only. |
| `GOOGLE_MAPS_SERVER_KEY` | API restriction: **Places API (New)** (and later Routes API). Application restriction: none is reliable on Vercel's dynamic egress IPs, so keep it server-only (never `NEXT_PUBLIC_`), rotate if exposed. |
| `NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID` (optional) | Maps Management → create a JavaScript vector Map ID — enables Advanced Markers. |

Use **different keys for staging and production**.

**Permissions** — a person with *Project Owner* or *Editor* creates keys; the engineer needs only the key values set in Vercel. Nobody needs to share their Google login.

**Data and terms we must follow** (built into the code; confirm with current terms at go-live)
- Places content is processed transiently; only Place IDs may be stored (`EvStation.googlePlaceId`). No harvesting Google results into the registry.
- Google attribution stays visible wherever Google data is shown.
- `evChargeOptions` fields are coverage-dependent. **First task once keys exist:** run the Jamaica capability test (checklist M01) and record which Jamaican chargers return connector counts, availability and `availabilityLastUpdateTime`.

**Cost notes** — requesting `evChargeOptions` puts Text Search in a higher (Enterprise) pricing tier. The plan's illustration (20k map loads + 5k details + 3k searches ≈ US$250/month) is illustrative only; measure real usage in staging.

**CSP** — `/energy-map` alone uses Google's Maps JavaScript allowlist (`*.googleapis.com`, `*.gstatic.com`, `*.google.com`, `'unsafe-eval'`, `blob:`) plus the OpenStreetMap tile host. Every other page keeps the strict policy.

## 3. EV charging data sources (M02) — needs your authorisation to contact

| Source | What to request | Status |
|---|---|---|
| JPS Charge 'n Go | Partner API / licensed export / OCPI feed: site + EVSE IDs, coordinates, connector groups, power sharing, hours, tariffs, operational status with observation timestamps, update frequency, attribution, storage/history rights, deep links | Not contacted |
| Evergo | Same | Not contacted |
| Open Charge Map | API key + per-source licence check for Jamaican records | Not contacted |
| Dealerships, hotels, malls | Permission to publish location, access rules, contact | Not contacted |

The outreach brief in plan §6.7 is ready to send. **Please confirm who should send it and from which mailbox** — I will not contact operators without explicit authorisation.

## 4. Other services the backlog will need

| Service | For | Needed by |
|---|---|---|
| Official tariff schedule (JPS / OUR) — a reviewer to enter an approved `TariffVersion` | Bill explainer marginal costs (E01) | Milestone 2 |
| Manufacturer datasheets + supplier docs for every stocked SKU, and the exact model numbers | Verified catalogue (F05) | **Now** — the catalogue can't recommend anything until a second admin verifies critical fields |
| Second admin account for evidence verification (two-person rule) | F05 | Now |
| Meteorological Service / ODPEM — confirm feed availability and redistribution rights | Storm centre (R01) | Milestone 3 |
| Document extraction provider (or Anthropic with retention settings reviewed) | Bill / proposal extraction (E01, R04) | Milestone 2 |
| Payment gateway confirmation (live Fygaro test payment) | Service bookings, deposits (C01–C03) | Milestone 3 |
| Upstash Redis | Shared rate limits across serverless instances (important for map/discovery cost control) | Before map goes public |
