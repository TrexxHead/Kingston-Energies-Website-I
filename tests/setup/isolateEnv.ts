/**
 * Keep the test run hermetic.
 *
 * `npm run vercel-build` runs the suite inside Vercel's build, where the real
 * production settings are present (database, Upstash, WhatsApp, payment and
 * mail keys, the site URL…). Tests are written for an unconfigured machine and
 * must never reach a real service, so every setting the app reads is removed
 * before any test file loads. A test that needs one sets it itself.
 *
 * `tests/envIsolation.test.ts` fails if app code starts reading a variable
 * that isn't cleared here.
 */

export const CLEARED_ENV = [
  'DATABASE_URL',
  'DIRECT_URL',
  'NEXTAUTH_URL',
  'NEXTAUTH_SECRET',
  'ADMIN_EMAIL',
  'ANTHROPIC_API_KEY',
  'BILL_BREAKDOWN_DAILY_CAP',
  'BILL_READ_DAILY_CAP',
  'ROOF_READ_DAILY_CAP',
  'CRON_SECRET',
  'EMAIL_API_KEY',
  'EMAIL_FROM',
  'FYGARO_LINK_URL',
  'FYGARO_WEBHOOK_SECRET',
  'GOOGLE_CLIENT_ID',
  'GOOGLE_CLIENT_SECRET',
  'GOOGLE_MAPS_SERVER_KEY',
  'GOOGLE_SHEETS_CLIENT_EMAIL',
  'GOOGLE_SHEETS_PRIVATE_KEY',
  'GOOGLE_SHEETS_SPREADSHEET_ID',
  'INTEGRATION_API_KEY',
  'MAP_DISCOVER_DAILY_CAP',
  'MICROSOFT_CLIENT_ID',
  'MICROSOFT_CLIENT_SECRET',
  'NHC_BASE_URL',
  'OCPI_FEEDS',
  'OSRM_BASE_URL',
  'PRODUCTION_READ_DAILY_CAP',
  'PVGIS_BASE_URL',
  'SUPABASE_SERVICE_ROLE_KEY',
  'SUPABASE_URL',
  'UPSTASH_REDIS_REST_TOKEN',
  'UPSTASH_REDIS_REST_URL',
  'VEHICLE_EPA_BASE_URL',
  'VEHICLE_VPIC_BASE_URL',
  'WHATSAPP_PHONE_NUMBER_ID',
  'WHATSAPP_TEMPLATE_BOOKING',
  'WHATSAPP_TEMPLATE_BOOKING_REMINDER',
  'WHATSAPP_TOKEN',
  'WIPAY_ACCOUNT_NUMBER',
  'WIPAY_API_KEY',
  'WIPAY_ENVIRONMENT',
]

/** Whole families of hosting/provider settings, including ones the app doesn't read yet. */
export const CLEARED_PREFIXES = [
  'NEXT_PUBLIC_',
  'VERCEL',
  'UPSTASH_',
  'KV_',
  'POSTGRES_',
  'SUPABASE_',
  'WHATSAPP_',
  'WIPAY_',
  'FYGARO_',
  'GOOGLE_',
  'EMAIL_',
  'RESEND_',
  'ANTHROPIC_',
]

/** Read by app code but safe and needed as-is. */
export const KEPT_ENV = ['NODE_ENV', 'TZ']

for (const name of Object.keys(process.env)) {
  if (CLEARED_ENV.includes(name) || CLEARED_PREFIXES.some((p) => name.startsWith(p))) {
    delete process.env[name]
  }
}
