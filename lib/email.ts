import { prisma } from '@/lib/prisma'
import { fmt } from '@/lib/catalog'

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://kingstonenergies.com'
const logoUrl = `${siteUrl}/images/logo-mark.png`

/** Shared branded header for every transactional email — logo, wordmark,
 *  slogan, and a status line specific to the email (e.g. "Order confirmed").
 *  Deliberately a different gradient/layout from the invoice header so the
 *  two don't read as the same document. */
function emailHeader(status: string): string {
  return `
    <div style="background:linear-gradient(135deg,#04547c,#1c4a44);padding:26px 24px;border-radius:16px 16px 0 0">
      <table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:collapse"><tr>
        <td style="vertical-align:middle;padding-right:12px"><img src="${logoUrl}" width="38" height="38" alt="" style="display:block" /></td>
        <td style="vertical-align:middle">
          <div style="color:#fff;font-size:19px;font-weight:800">Kingston Energies</div>
          <div style="color:rgba(234,242,236,.75);font-size:10.5px;margin-top:2px;letter-spacing:.02em">Powering Progress, <span style="font-style:italic">Charging Initiatives</span></div>
        </td>
      </tr></table>
      <div style="color:rgba(234,242,236,.9);font-size:13px;margin-top:14px;padding-top:12px;border-top:1px solid rgba(255,255,255,.14)">${status}</div>
    </div>`
}

/**
 * Wrap arbitrary email body HTML in the standard Kingston Energies branded
 * shell (logo, wordmark, slogan, status line). Use this for every outgoing
 * email — order updates, cancellations, campaigns, NPS invites — so nothing
 * goes out as plain unbranded text.
 */
export function wrapEmailHtml(status: string, bodyHtml: string): string {
  return `
  <div style="font-family:Arial,Helvetica,sans-serif;max-width:520px;margin:0 auto;color:#1c2a25">
    ${emailHeader(status)}
    <div style="border:1px solid #e2e8e4;border-top:none;padding:24px;border-radius:0 0 16px 16px">
      ${bodyHtml}
    </div>
  </div>`
}

/**
 * Transactional email seam.
 *
 * If EMAIL_API_KEY + EMAIL_FROM are set, order confirmations are sent via the
 * Resend REST API (https://resend.com — no SDK dependency, just fetch). Without
 * them, this no-ops gracefully so checkout still works in development / before
 * an email provider is chosen. Swap the transport in `deliver()` for any provider.
 */

interface OrderEmailInput {
  to: string
  customerName: string
  orderNo: string
  total: number
  items: { name: string; qty: number; price: number }[]
  /** Lets the "track your order" link go straight to this order without asking the customer to sign in. */
  trackToken?: string
}

interface VerificationEmailInput {
  to: string
  name: string
  verifyUrl: string
}

interface PasswordResetEmailInput {
  to: string
  name: string
  resetUrl: string
}

const FROM = process.env.EMAIL_FROM // e.g. "Kingston Energies <orders@kingstonenergies.com>"
const API_KEY = process.env.EMAIL_API_KEY

export function isEmailConfigured(): boolean {
  return Boolean(API_KEY && FROM)
}

export async function sendOrderConfirmation(input: OrderEmailInput): Promise<void> {
  const subject = `Your Kingston Energies order ${input.orderNo}`
  const html = renderOrderHtml(input)

  if (!isEmailConfigured()) {
    // Visible in server logs so it's obvious an email *would* have been sent.
    console.info(`[email] skipped (no provider configured): "${subject}" → ${input.to}`)
    return
  }

  try {
    await deliver({ to: input.to, subject, html })
  } catch (err) {
    // Never let email failure break the order flow.
    console.error('[email] failed to send order confirmation:', err)
  }
}

/**
 * Alert every admin account (plus ADMIN_EMAIL, if it's not one of them
 * already) the moment a new order is placed, so orders that need manual
 * follow-up — bank transfer, Lynk, PayPal, cash on delivery — get seen
 * promptly instead of waiting for someone to check the dashboard.
 * Best-effort: never throws, never blocks the checkout response.
 */
/** Every admin account's email, plus ADMIN_EMAIL if it's not one of them already. */
async function adminRecipients(): Promise<string[]> {
  let adminEmails: string[] = []
  try {
    const admins = await prisma.user.findMany({
      where: { role: { in: ['ADMIN', 'SUPER_ADMIN'] } },
      select: { email: true },
    })
    adminEmails = admins.map((a) => a.email)
  } catch (err) {
    console.error('[email] failed to load admin recipients:', err)
  }
  const envAdmin = process.env.ADMIN_EMAIL
  return Array.from(new Set([...adminEmails, ...(envAdmin ? [envAdmin] : [])])).filter(Boolean)
}

export async function sendNewOrderAlert(input: {
  orderNo: string
  customerName: string
  total: number
  paymentMethod: string | null
  items: { name: string; qty: number; price: number }[]
}): Promise<void> {
  if (!isEmailConfigured()) {
    console.info(`[email] skipped new-order alert for ${input.orderNo} (no provider configured)`)
    return
  }

  const recipients = await adminRecipients()
  if (recipients.length === 0) return

  const site = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://kingstonenergies.com'
  const rows = input.items
    .map(
      (i) =>
        `<tr><td style="padding:5px 0;color:#1c2a25">${escapeHtml(i.name)} × ${i.qty}</td><td style="padding:5px 0;text-align:right;color:#1c2a25">${fmt(i.price * i.qty)}</td></tr>`,
    )
    .join('')

  const html = wrapEmailHtml(
    'New order placed',
    `<p><strong>${escapeHtml(input.customerName)}</strong> just placed order <strong>${input.orderNo}</strong>.</p>` +
      `<table style="width:100%;border-collapse:collapse;margin-top:10px;font-size:13.5px">${rows}
        <tr><td style="padding:8px 0 0;border-top:1px solid #e2e8e4;font-weight:700">Total</td>
        <td style="padding:8px 0 0;border-top:1px solid #e2e8e4;text-align:right;font-weight:700">${fmt(input.total)}</td></tr>
      </table>` +
      `<p style="font-size:12.5px;color:#556059;margin-top:14px">Payment method: ${escapeHtml(input.paymentMethod ?? 'N/A')}</p>` +
      `<a href="${site}/admin/dashboard" style="display:inline-block;margin-top:12px;background:#1f6b45;color:#fff;text-decoration:none;padding:10px 20px;border-radius:999px;font-weight:600;font-size:13px">Open admin dashboard</a>`,
  )

  try {
    await Promise.all(recipients.map((to) => deliver({ to, subject: `New order ${input.orderNo}: ${fmt(input.total)}`, html })))
  } catch (err) {
    console.error('[email] failed to send new-order alert:', err)
  }
}

/**
 * Alert every admin the moment a customer uploads proof of payment for their
 * order, so it can be checked and the order marked paid without the customer
 * having to follow up. Subject carries the customer's name and order number
 * per spec; the file itself lives in private storage and is opened from the
 * admin dashboard (mints a fresh signed URL), not attached to the email.
 */
export async function sendProofOfPaymentAlert(input: { orderNo: string; customerName: string }): Promise<void> {
  if (!isEmailConfigured()) {
    console.info(`[email] skipped proof-of-payment alert for ${input.orderNo} (no provider configured)`)
    return
  }

  const recipients = await adminRecipients()
  if (recipients.length === 0) return

  const site = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://kingstonenergies.com'
  const html = wrapEmailHtml(
    'Proof of payment uploaded',
    `<p><strong>${escapeHtml(input.customerName)}</strong> uploaded proof of payment for order <strong>${input.orderNo}</strong>.</p>` +
      `<p style="font-size:13px;color:#556059">Open the order in the dashboard to review it and mark the order as paid.</p>` +
      `<a href="${site}/admin/dashboard" style="display:inline-block;margin-top:12px;background:#1f6b45;color:#fff;text-decoration:none;padding:10px 20px;border-radius:999px;font-weight:600;font-size:13px">Open admin dashboard</a>`,
  )

  try {
    await Promise.all(
      recipients.map((to) =>
        deliver({ to, subject: `${input.customerName}: Proof of Payment for Order ${input.orderNo}`, html }),
      ),
    )
  } catch (err) {
    console.error('[email] failed to send proof-of-payment alert:', err)
  }
}

/**
 * Alert admins the moment someone submits the Energy Checkup's "Talk to us"
 * consultation request (solar / bigger-investment tier). Carries the
 * customer's own checkup numbers (estimated kWh, effective rate, indicative
 * solar range) alongside what they told us in the form, so a rep can call
 * prepared instead of starting from zero.
 */
export async function sendConsultationRequestAlert(input: {
  name: string
  email: string
  phone: string
  interest: string
  contactMethod: string
  bestTime: string
  timeline: string
  notes: string | null
  mode: 'HOME' | 'BUSINESS'
  estimatedKwh: number
  effectiveRate: number
  solarKw: number | null
  solarCostLow: number | null
  solarCostHigh: number | null
}): Promise<void> {
  if (!isEmailConfigured()) {
    console.info(`[email] skipped consultation-request alert for ${input.email} (no provider configured)`)
    return
  }

  const recipients = await adminRecipients()
  if (recipients.length === 0) return

  const site = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://kingstonenergies.com'
  const solarLine =
    input.solarKw !== null
      ? `<tr><td style="padding:5px 0;color:#556059">Indicative solar size</td><td style="padding:5px 0;text-align:right;color:#1c2a25">~${input.solarKw.toFixed(1)} kW (${fmt(input.solarCostLow ?? 0)}–${fmt(input.solarCostHigh ?? 0)})</td></tr>`
      : ''

  const html = wrapEmailHtml(
    'New consultation request — Energy Checkup',
    `<p><strong>${escapeHtml(input.name)}</strong> asked to talk to a rep from their Energy Checkup results.</p>` +
      `<table style="width:100%;border-collapse:collapse;margin-top:10px;font-size:13.5px">
        <tr><td style="padding:5px 0;color:#556059">Interested in</td><td style="padding:5px 0;text-align:right;color:#1c2a25">${escapeHtml(input.interest)}</td></tr>
        <tr><td style="padding:5px 0;color:#556059">Prefers</td><td style="padding:5px 0;text-align:right;color:#1c2a25">${escapeHtml(input.contactMethod)} · ${escapeHtml(input.bestTime)}</td></tr>
        <tr><td style="padding:5px 0;color:#556059">Timeline</td><td style="padding:5px 0;text-align:right;color:#1c2a25">${escapeHtml(input.timeline)}</td></tr>
        <tr><td style="padding:5px 0;color:#556059">Checkup type</td><td style="padding:5px 0;text-align:right;color:#1c2a25">${input.mode === 'HOME' ? 'Household' : 'Business'}</td></tr>
        <tr><td style="padding:5px 0;color:#556059">Estimated usage</td><td style="padding:5px 0;text-align:right;color:#1c2a25">${Math.round(input.estimatedKwh)} kWh/month at J$${input.effectiveRate.toFixed(1)}/kWh</td></tr>
        ${solarLine}
      </table>` +
      (input.notes ? `<p style="font-size:13px;color:#1c2a25;margin-top:12px"><strong>Notes:</strong> ${escapeHtml(input.notes)}</p>` : '') +
      `<p style="font-size:13px;color:#556059;margin-top:14px">Contact: <a href="mailto:${escapeHtml(input.email)}">${escapeHtml(input.email)}</a>${input.phone ? ` · ${escapeHtml(input.phone)}` : ''}</p>` +
      `<a href="${site}/admin/dashboard/customers" style="display:inline-block;margin-top:12px;background:#1f6b45;color:#fff;text-decoration:none;padding:10px 20px;border-radius:999px;font-weight:600;font-size:13px">Open in CRM</a>`,
  )

  try {
    await Promise.all(recipients.map((to) => deliver({ to, subject: `Consultation request: ${input.name} (${input.interest})`, html })))
  } catch (err) {
    console.error('[email] failed to send consultation-request alert:', err)
  }
}

interface QuoteRequestItem {
  name: string
  qty: number
  price: number
}

/**
 * The /contact "quote request" flow's automatic follow-up: a branded quote
 * confirmation to the customer's own inbox the moment they submit (with the
 * specific products they asked for, if any, and an indicative total — a real
 * rep still confirms final pricing and availability), plus the same detail
 * to admins so it can be actioned without waiting on the CRM.
 */
export async function sendQuoteRequestEmails(input: {
  toCustomer: string
  customerName: string
  shoppingFor: string
  interests: string[]
  items: QuoteRequestItem[]
  area: string | null
  timeframe: string
}): Promise<void> {
  if (!isEmailConfigured()) {
    console.info(`[email] skipped quote-request emails for ${input.toCustomer} (no provider configured)`)
    return
  }

  const itemTotal = input.items.reduce((s, i) => s + i.price * i.qty, 0)
  const itemRows = input.items
    .map(
      (i) =>
        `<tr><td style="padding:5px 0;color:#1c2a25">${escapeHtml(i.name)} × ${i.qty}</td><td style="padding:5px 0;text-align:right;color:#1c2a25">${fmt(i.price * i.qty)}</td></tr>`,
    )
    .join('')
  const itemsTable = input.items.length
    ? `<table style="width:100%;border-collapse:collapse;margin-top:10px;font-size:13.5px">${itemRows}
        <tr><td style="padding:8px 0 0;border-top:1px solid #e2e8e4;font-weight:700">Indicative total</td>
        <td style="padding:8px 0 0;border-top:1px solid #e2e8e4;text-align:right;font-weight:700">${fmt(itemTotal)}</td></tr>
      </table>`
    : ''

  const detailRows = `
    <tr><td style="padding:5px 0;color:#556059">Shopping for</td><td style="padding:5px 0;text-align:right;color:#1c2a25">${escapeHtml(input.shoppingFor)}</td></tr>
    ${input.interests.length ? `<tr><td style="padding:5px 0;color:#556059">Interested in</td><td style="padding:5px 0;text-align:right;color:#1c2a25">${escapeHtml(input.interests.join(', '))}</td></tr>` : ''}
    ${input.area ? `<tr><td style="padding:5px 0;color:#556059">Area</td><td style="padding:5px 0;text-align:right;color:#1c2a25">${escapeHtml(input.area)}</td></tr>` : ''}
    <tr><td style="padding:5px 0;color:#556059">Timeframe</td><td style="padding:5px 0;text-align:right;color:#1c2a25">${escapeHtml(input.timeframe)}</td></tr>
  `

  const site = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://kingstonenergies.com'

  const customerHtml = wrapEmailHtml(
    'Your quote request',
    `<p>Hi ${escapeHtml(input.customerName)}, thanks for reaching out — here&apos;s what we received.</p>` +
      (itemsTable ||
        `<p style="font-size:13px;color:#556059">No specific products yet — a rep will follow up to scope exactly what you need.</p>`) +
      `<table style="width:100%;border-collapse:collapse;margin-top:14px;font-size:13.5px">${detailRows}</table>` +
      `<p style="font-size:12.5px;color:#556059;margin-top:14px">${input.items.length ? 'This total is indicative — final pricing, stock and delivery are confirmed by a real person.' : ''} A Kingston Energies rep will reach out within one working day.</p>` +
      `<a href="${site}/shop" style="display:inline-block;margin-top:12px;background:#1f6b45;color:#fff;text-decoration:none;padding:10px 20px;border-radius:999px;font-weight:600;font-size:13px">Keep browsing</a>`,
  )

  const adminHtml = wrapEmailHtml(
    'New quote request',
    `<p><strong>${escapeHtml(input.customerName)}</strong> (${escapeHtml(input.toCustomer)}) requested a quote.</p>` +
      itemsTable +
      `<table style="width:100%;border-collapse:collapse;margin-top:14px;font-size:13.5px">${detailRows}</table>` +
      `<a href="${site}/admin/dashboard/customers" style="display:inline-block;margin-top:12px;background:#1f6b45;color:#fff;text-decoration:none;padding:10px 20px;border-radius:999px;font-weight:600;font-size:13px">Open in CRM</a>`,
  )

  try {
    await deliver({ to: input.toCustomer, subject: 'Your Kingston Energies quote request', html: customerHtml })
  } catch (err) {
    console.error('[email] failed to send quote confirmation to customer:', err)
  }

  try {
    const recipients = await adminRecipients()
    await Promise.all(recipients.map((to) => deliver({ to, subject: `Quote request: ${input.customerName}`, html: adminHtml })))
  } catch (err) {
    console.error('[email] failed to send quote-request admin alert:', err)
  }
}

export async function sendVerificationEmail(input: VerificationEmailInput): Promise<void> {
  const subject = 'Confirm your Kingston Energies account'
  const html = renderVerificationHtml(input)

  if (!isEmailConfigured()) {
    // Dev fallback: print the link so signup is testable without an email provider configured.
    console.info(`[email] skipped (no provider configured): "${subject}" → ${input.to}\n  verify link: ${input.verifyUrl}`)
    return
  }

  try {
    await deliver({ to: input.to, subject, html })
  } catch (err) {
    console.error('[email] failed to send verification email:', err)
  }
}

/** A sign-in code. Throws if it can't be sent, so the page never says "check your inbox" when nothing went out. */
export async function sendSignInCode(to: string, code: string): Promise<void> {
  if (!isEmailConfigured()) throw new Error('no e-mail provider configured')
  await deliver({
    to,
    subject: `${code} is your Kingston Energies code`,
    html: wrapEmailHtml(
      'Your sign-in code',
      `<p style="margin:0 0 12px;font-size:15px">Enter this code on the page you left open:</p>
       <p style="margin:0 0 16px;font-size:34px;font-weight:800;letter-spacing:.18em;font-family:Consolas,Menlo,monospace">${code}</p>
       <p style="margin:0;font-size:13px;color:#56655e">It works once, for 10 minutes. We will never call or message you to ask for it. If you didn’t ask for a code, you can ignore this email.</p>`,
    ),
  })
}

export async function sendPasskeyAdded(to: string, device: string): Promise<void> {
  if (!isEmailConfigured()) return
  const body = `<p style="margin:0 0 12px;font-size:15px">A passkey (${device}) was added to your account. You can now sign in with it.</p>
    <p style="margin:0;font-size:13px;color:#56655e">Wasn’t you? Remove it under <a href="${siteUrl}/hub/settings">Settings</a>, change your password if you use one, and tell us.</p>`
  await deliver({ to, subject: 'A passkey was added to your account', html: wrapEmailHtml('Passkey added', body) }).catch((e) => console.error('[email] passkey notice not sent:', e))
}

export async function sendPasswordResetEmail(input: PasswordResetEmailInput): Promise<void> {
  const subject = 'Reset your Kingston Energies password'
  const html = renderPasswordResetHtml(input)

  if (!isEmailConfigured()) {
    // Dev fallback: print the link so reset is testable without an email provider configured.
    console.info(`[email] skipped (no provider configured): "${subject}" → ${input.to}\n  reset link: ${input.resetUrl}`)
    return
  }

  try {
    await deliver({ to: input.to, subject, html })
  } catch (err) {
    console.error('[email] failed to send password reset email:', err)
  }
}

/** Send an invoice email. Returns whether it actually went out. */
export async function sendInvoiceEmail(input: { to: string; orderNo: string; html: string }): Promise<boolean> {
  if (!isEmailConfigured()) {
    console.info(`[email] skipped invoice ${input.orderNo} (no provider configured) → ${input.to}`)
    return false
  }
  try {
    await deliver({ to: input.to, subject: `Invoice ${input.orderNo} from Kingston Energies`, html: input.html })
    return true
  } catch (err) {
    console.error('[email] failed to send invoice:', err)
    return false
  }
}

/**
 * Send a campaign email to many recipients. Best-effort per recipient; returns
 * how many were accepted. No-ops (returns 0) when no provider is configured.
 */
export async function sendBulkEmail(recipients: string[], subject: string, html: string): Promise<number> {
  if (!isEmailConfigured()) {
    console.info(`[email] skipped campaign "${subject}" (no provider) → ${recipients.length} recipients`)
    return 0
  }
  let sent = 0
  for (const to of recipients) {
    try {
      await deliver({ to, subject, html })
      sent++
    } catch (err) {
      console.error(`[email] campaign send failed for ${to}:`, err)
    }
  }
  return sent
}

/**
 * Same as sendBulkEmail, but the HTML is generated per-recipient — for
 * campaign sends, where each customer needs their own unsubscribe link
 * baked in rather than one shared blob going out to everyone.
 */
export async function sendPersonalizedBulkEmail(recipients: string[], subject: string, htmlFor: (email: string) => string): Promise<number> {
  if (!isEmailConfigured()) {
    console.info(`[email] skipped campaign "${subject}" (no provider) → ${recipients.length} recipients`)
    return 0
  }
  let sent = 0
  for (const to of recipients) {
    try {
      await deliver({ to, subject, html: htmlFor(to) })
      sent++
    } catch (err) {
      console.error(`[email] campaign send failed for ${to}:`, err)
    }
  }
  return sent
}

/**
 * Daily station re-check list for admins (Energy Map, roadmap M2). Skipped
 * — with a log line — when no e-mail provider is configured or nothing is due.
 */
export async function sendStationStatusDigest(digest: import('./map/reminders').ReminderDigest): Promise<{ sent: number; skipped?: string }> {
  if (digest.isEmpty) return { sent: 0, skipped: 'nothing due' }
  if (!isEmailConfigured()) {
    console.info('[email] skipped station status digest (no provider configured)')
    return { sent: 0, skipped: 'no provider' }
  }
  const recipients = await adminRecipients()
  if (recipients.length === 0) return { sent: 0, skipped: 'no admin recipients' }
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://kingstonenergies.com'
  const day = (iso: string) => new Date(iso).toLocaleDateString('en-JM', { timeZone: 'America/Jamaica', day: 'numeric', month: 'short' })
  const link = (id: string, name: string) => `<a href="${site}/admin/dashboard/platform/map?station=${encodeURIComponent(id)}" style="color:#1f6b45;font-weight:600">${escapeHtml(name)}</a>`
  const section = (title: string, note: string, rows: string[]) =>
    rows.length ? `<h3 style="margin:18px 0 4px;font-size:15px">${title} (${rows.length})</h3><p style="margin:0 0 6px;font-size:12.5px;color:#556059">${note}</p><ul style="margin:0;padding-left:18px;font-size:13.5px;line-height:1.6">${rows.join('')}</ul>` : ''
  const item = (i: import('./map/reminders').ReminderItem, verb: string) => `<li>${link(i.stationId, i.name)} · ${escapeHtml(i.parish)} · ${escapeHtml(i.connectors.join(', '))} — ${verb} ${day(i.checkedAt)}</li>`
  const html = wrapEmailHtml(
    'Chargers to re-check today',
    `<p>These Energy Map stations need a fresh check (site visit, call or operator app) so the public map stays accurate.</p>` +
      section('Pending “not working” reports', 'Drivers reported a problem. Nothing changes on the map until you record a check.', digest.faultReports.map((r) => `<li>${link(r.stationId, r.stationName)} — ${escapeHtml(r.kind.replace(/_/g, ' '))}, seen ${day(r.observedAt)}</li>`)) +
      section('Working check expires within a day', 'Re-check today or these show “Status unknown” tomorrow.', digest.expiringSoon.map((i) => item(i, 'confirmed working'))) +
      section('Now showing “Status unknown”', 'The working check lapsed in the last day.', digest.justLapsed.map((i) => item(i, 'last confirmed'))) +
      section('Out of service for over a week', 'Has it been repaired?', digest.longFaults.map((i) => item(i, 'marked out of service'))),
  )
  const total = digest.faultReports.length + digest.expiringSoon.length + digest.justLapsed.length + digest.longFaults.length
  let sent = 0
  await Promise.all(
    recipients.map(async (to) => {
      try {
        await deliver({ to, subject: `Energy Map: ${total} charger${total === 1 ? '' : 's'} to re-check`, html })
        sent++
      } catch (err) {
        console.error('[email] failed to send station status digest:', err)
      }
    }),
  )
  return { sent }
}

/** Booking received: confirmation to the customer (if they gave an e-mail) and an alert to admins. */
export async function sendBookingEmails(b: { bookingNo: string; serviceName: string; date: string; window: string; customerName: string; email: string | null; phone: string; parish: string; address: string | null; notes: string | null; depositAmount: number; manageToken?: string | null }, payOnline: boolean): Promise<void> {
  if (!isEmailConfigured()) {
    console.info(`[email] skipped booking emails for ${b.bookingNo} (no provider configured)`)
    return
  }
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://kingstonenergies.com'
  const when = `${new Date(`${b.date}T12:00:00Z`).toLocaleDateString('en-JM', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })}, ${b.window}`
  const deposit = b.depositAmount > 0 ? (payOnline ? `<p>Your booking is held while the ${fmt(b.depositAmount)} deposit is paid. If the payment page closed, reply to this e-mail and we’ll help.</p>` : `<p>A ${fmt(b.depositAmount)} deposit applies — we’ll contact you to arrange it.</p>`) : ''
  if (b.email) {
    try {
      await deliver({
        to: b.email,
        subject: `Booking ${b.bookingNo} received — ${b.serviceName}`,
        html: wrapEmailHtml('Booking received', `<p>Hi ${escapeHtml(b.customerName)}, thanks — we’ve received your request for <strong>${escapeHtml(b.serviceName)}</strong> on <strong>${escapeHtml(when)}</strong> (reference ${b.bookingNo}).</p>${deposit}<p>A member of our team will confirm the visit with you by phone.</p>${b.manageToken ? manageLinkHtml(site, b.manageToken) : ''}`),
      })
    } catch (err) {
      console.error('[email] booking confirmation failed:', err)
    }
  }
  try {
    const recipients = await adminRecipients()
    const html = wrapEmailHtml('New booking', `<p><strong>${escapeHtml(b.customerName)}</strong> (${escapeHtml(b.phone)}${b.email ? `, ${escapeHtml(b.email)}` : ''}) booked <strong>${escapeHtml(b.serviceName)}</strong> for ${escapeHtml(when)} in ${escapeHtml(b.parish)}.</p>${b.address ? `<p>${escapeHtml(b.address)}</p>` : ''}${b.notes ? `<p>${escapeHtml(b.notes)}</p>` : ''}<p>Deposit: ${b.depositAmount > 0 ? `${fmt(b.depositAmount)} (${payOnline ? 'online, awaiting payment' : 'to arrange'})` : 'none'}</p><a href="${site}/admin/dashboard/platform/bookings" style="color:#1f6b45;font-weight:600">Open bookings</a>`)
    await Promise.all(recipients.map((to) => deliver({ to, subject: `Booking ${b.bookingNo}: ${b.serviceName}, ${when}`, html })))
  } catch (err) {
    console.error('[email] booking admin alert failed:', err)
  }
}

async function deliver({ to, subject, html }: { to: string; subject: string; html: string }): Promise<void> {
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ from: FROM, to, subject, html }),
  })
  if (!res.ok) {
    throw new Error(`Email provider returned ${res.status}: ${await res.text()}`)
  }
}

function renderOrderHtml(input: OrderEmailInput): string {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://kingstonenergies.com'
  const trackUrl = input.trackToken
    ? `${siteUrl}/track?no=${encodeURIComponent(input.orderNo)}&t=${input.trackToken}`
    : `${siteUrl}/track`
  const rows = input.items
    .map(
      (i) =>
        `<tr><td style="padding:6px 0;color:#1c2a25">${i.name} × ${i.qty}</td><td style="padding:6px 0;text-align:right;color:#1c2a25">${fmt(
          i.price * i.qty
        )}</td></tr>`
    )
    .join('')

  return `
  <div style="font-family:Arial,Helvetica,sans-serif;max-width:520px;margin:0 auto;color:#1c2a25">
    ${emailHeader('Order confirmed')}
    <div style="border:1px solid #e2e8e4;border-top:none;padding:24px;border-radius:0 0 16px 16px">
      <p>Hi ${input.customerName}, thanks for your order.</p>
      <p style="font-size:14px;color:#556059">Order number <strong style="color:#1c2a25">${input.orderNo}</strong></p>
      <table style="width:100%;border-collapse:collapse;margin-top:12px;font-size:14px">${rows}
        <tr><td style="padding:12px 0 0;border-top:1px solid #e2e8e4;font-weight:700">Total</td>
        <td style="padding:12px 0 0;border-top:1px solid #e2e8e4;text-align:right;font-weight:700">${fmt(input.total)}</td></tr>
      </table>
      <p style="font-size:13px;color:#556059;margin-top:20px">We'll let you know when it's on the way. <a href="${trackUrl}" style="color:#47701a">Track your order</a> any time.</p>
      <div style="margin-top:20px;padding:14px 16px;background:#f2f7f3;border-radius:12px">
        <div style="font-weight:700;font-size:13px;color:#1c2a25">Your warranty &amp; returns</div>
        <p style="font-size:12.5px;color:#556059;margin:6px 0 0;line-height:1.5">Every item includes a <strong>14-day return window</strong> plus the manufacturer's warranty. Keep this email as proof of purchase. To make a claim, just reply or contact us at kingstonenergies.com. Care tips for your device are on each product page.</p>
      </div>
    </div>
  </div>`
}

function renderPasswordResetHtml(input: PasswordResetEmailInput): string {
  return `
  <div style="font-family:Arial,Helvetica,sans-serif;max-width:520px;margin:0 auto;color:#1c2a25">
    ${emailHeader('Reset your password')}
    <div style="border:1px solid #e2e8e4;border-top:none;padding:24px;border-radius:0 0 16px 16px">
      <p>Hi ${input.name}, we got a request to reset your password.</p>
      <p style="font-size:14px;color:#556059">Click below to choose a new one. If you didn't ask for this, you can safely ignore this email, your password won't change.</p>
      <a href="${input.resetUrl}" style="display:inline-block;margin-top:16px;padding:12px 24px;background:#1c4a44;color:#fff;text-decoration:none;border-radius:999px;font-weight:700;font-size:14px">Reset my password</a>
      <p style="font-size:12px;color:#8a938d;margin-top:20px">This link expires in 1 hour.</p>
    </div>
  </div>`
}

function renderVerificationHtml(input: VerificationEmailInput): string {
  return `
  <div style="font-family:Arial,Helvetica,sans-serif;max-width:520px;margin:0 auto;color:#1c2a25">
    ${emailHeader('Confirm your account')}
    <div style="border:1px solid #e2e8e4;border-top:none;padding:24px;border-radius:0 0 16px 16px">
      <p>Hi ${input.name}, welcome to Kingston Energies.</p>
      <p style="font-size:14px;color:#556059">Confirm your email address to activate your account and start tracking orders.</p>
      <a href="${input.verifyUrl}" style="display:inline-block;margin-top:16px;padding:12px 24px;background:#1c4a44;color:#fff;text-decoration:none;border-radius:999px;font-weight:700;font-size:14px">Confirm my email</a>
      <p style="font-size:12px;color:#8a938d;margin-top:20px">This link expires in 24 hours. If you didn't create this account, you can ignore this email.</p>
    </div>
  </div>`
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string))
}

/**
 * Solar project emails: a new project from the online designer (customer
 * confirmation + admin alert), a quote ready to review, and stage updates.
 * Best-effort; never throws.
 */
export async function sendSolarProjectEmail(input: {
  kind: 'created' | 'quote_sent' | 'stage'
  projectNo: string
  customerName: string
  email: string
  summary: string[]
  stageLabel?: string
  stageText?: string
}): Promise<void> {
  if (!isEmailConfigured()) {
    console.info(`[email] skipped solar-project ${input.kind} email for ${input.projectNo} (no provider configured)`)
    return
  }
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://kingstonenergies.com'
  const link = `${site}/hub/projects`
  const btn = (href: string, text: string) => `<a href="${href}" style="display:inline-block;margin-top:14px;background:#1f6b45;color:#fff;text-decoration:none;padding:10px 20px;border-radius:999px;font-weight:600;font-size:13px">${text}</a>`
  const list = `<ul style="font-size:13.5px;color:#1c2a25;padding-left:18px">${input.summary.map((l) => `<li>${escapeHtml(l)}</li>`).join('')}</ul>`
  const hi = `<p>Hi ${escapeHtml(input.customerName)},</p>`
  const ref = `<p style="font-size:12.5px;color:#556059">Project ${escapeHtml(input.projectNo)}. Sign in with ${escapeHtml(input.email)} to follow it.</p>`
  try {
    if (input.kind === 'created') {
      await deliver({ to: input.email, subject: `Your solar design ${input.projectNo}`, html: wrapEmailHtml('We have your solar design', `${hi}<p>Thanks — here’s the design you sent. We’ll call to arrange a site survey, then send your quote.</p>${list}${ref}${btn(link, 'Follow your project')}`) })
      const admins = await adminRecipients()
      await Promise.all(admins.map((to) => deliver({ to, subject: `New solar project ${input.projectNo}: ${input.customerName}`, html: wrapEmailHtml('New solar project', `<p><strong>${escapeHtml(input.customerName)}</strong> (${escapeHtml(input.email)}) sent a design.</p>${list}${btn(`${site}/admin/dashboard/platform/projects`, 'Open the project')}`) })))
    } else if (input.kind === 'quote_sent') {
      await deliver({ to: input.email, subject: `Your solar quote ${input.projectNo} is ready`, html: wrapEmailHtml('Your quote is ready', `${hi}<p>Your quotation is ready to review and accept online.</p>${list}${ref}${btn(link, 'Review your quote')}`) })
    } else {
      await deliver({ to: input.email, subject: `Solar project ${input.projectNo}: ${input.stageLabel ?? 'update'}`, html: wrapEmailHtml(input.stageLabel ?? 'Project update', `${hi}<p>${escapeHtml(input.stageText ?? 'Your project has moved forward.')}</p>${ref}${btn(link, 'See the details')}`) })
    }
  } catch (err) {
    console.error('[email] solar project email failed:', err)
  }
}

const visitWhen = (date: string, window: string) => `${new Date(`${date}T12:00:00Z`).toLocaleDateString('en-JM', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })}, ${window}`
function manageLinkHtml(site: string, token: string): string {
  return `<p><a href="${site}/book/manage/${token}" style="color:#1f6b45;font-weight:600">Move, cancel or add this visit to your calendar</a> — the link is private to you.</p>`
}

/** Customer moved or cancelled their own booking: tell admins, and confirm to the customer if they gave an e-mail. */
export async function sendBookingChangeEmails(
  b: { bookingNo: string; serviceName: string; date: string; window: string; customerName: string; email: string | null; phone: string; manageToken: string | null },
  change: { kind: 'rescheduled'; from: { date: string; window: string } } | { kind: 'cancelled'; reason: string | null },
): Promise<void> {
  if (!isEmailConfigured()) {
    console.info(`[email] skipped booking change emails for ${b.bookingNo} (no provider configured)`)
    return
  }
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://kingstonenergies.com'
  const what =
    change.kind === 'rescheduled'
      ? `moved from ${escapeHtml(visitWhen(change.from.date, change.from.window))} to <strong>${escapeHtml(visitWhen(b.date, b.window))}</strong>`
      : `cancelled${change.reason ? ` — reason given: “${escapeHtml(change.reason)}”` : ''}`
  if (b.email) {
    try {
      await deliver({
        to: b.email,
        subject: `Booking ${b.bookingNo} ${change.kind === 'rescheduled' ? 'moved' : 'cancelled'}`,
        html: wrapEmailHtml(change.kind === 'rescheduled' ? 'Booking moved' : 'Booking cancelled', `<p>Hi ${escapeHtml(b.customerName)}, your ${escapeHtml(b.serviceName)} visit (${b.bookingNo}) was ${what}.</p>${change.kind === 'rescheduled' && b.manageToken ? manageLinkHtml(site, b.manageToken) : ''}<p>If you didn’t make this change, reply to this e-mail straight away.</p>`),
      })
    } catch (err) {
      console.error('[email] booking change confirmation failed:', err)
    }
  }
  try {
    const recipients = await adminRecipients()
    const html = wrapEmailHtml('Booking changed by customer', `<p><strong>${escapeHtml(b.customerName)}</strong> (${escapeHtml(b.phone)}) ${what}: ${escapeHtml(b.serviceName)}, ${b.bookingNo}.</p><a href="${site}/admin/dashboard/platform/bookings" style="color:#1f6b45;font-weight:600">Open bookings</a>`)
    await Promise.all(recipients.map((to) => deliver({ to, subject: `Booking ${b.bookingNo} ${change.kind} by customer`, html })))
  } catch (err) {
    console.error('[email] booking change admin alert failed:', err)
  }
}

/** Day-before reminder to the customer. Returns whether an e-mail went out. */
export async function sendBookingReminderEmail(b: { bookingNo: string; serviceName: string; date: string; window: string; customerName: string; email: string | null; manageToken: string | null }): Promise<boolean> {
  if (!b.email || !isEmailConfigured()) return false
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://kingstonenergies.com'
  try {
    await deliver({
      to: b.email,
      subject: `Reminder: ${b.serviceName} tomorrow (${b.bookingNo})`,
      html: wrapEmailHtml('Visit tomorrow', `<p>Hi ${escapeHtml(b.customerName)}, a reminder that your <strong>${escapeHtml(b.serviceName)}</strong> visit is <strong>${escapeHtml(visitWhen(b.date, b.window))}</strong> (reference ${b.bookingNo}).</p><p>Please make sure someone is home and we can reach the meter and the area we’re looking at. If you can’t make it, call or WhatsApp us today.</p>`),
    })
    return true
  } catch (err) {
    console.error('[email] booking reminder failed:', err)
    return false
  }
}
