import Link from 'next/link'
import { BadgeCheck, Phone, Mail, Globe, Images } from 'lucide-react'
import Navbar from '@/components/Navbar'
import Footer from '@/components/Footer'
import JsonLd from '@/components/JsonLd'
import { buildBreadcrumbs } from '@/lib/structuredData'
import { prisma } from '@/lib/prisma'
import { availabilityCurrent, publishProblem } from '@/lib/installers'
import { PARISHES } from '@/lib/map/parishes'
import CallbackRequest from '@/components/CallbackRequest'

const INSTALL_SERVICES = ['Solar system', 'Battery backup', 'EV home charger', 'Electrical inspection', 'Something else']

export const metadata = {
  title: 'Licensed solar and electrical installers in Jamaica',
  description: 'Installers whose electrical licence Kingston Energies has checked — with what we saw and when — for solar, battery backup and EV charger installs.',
}
export const revalidate = 600

/** From our going-solar guide: what a good installer can show you. */
const ASK: [string, string][] = [
  ['“Can I see your electrical licence?”', 'The installation must be certified under the Government Electrical Regulator by a licensed inspector.'],
  ['“Will you come and look first?”', 'A price without a visit misses the roof’s condition, the shade and your main panel.'],
  ['“Is every line priced?”', 'Panels, inverter, battery, racking, cable, protection, inspection and labour, each on its own line.'],
  ['“What wind speed is the racking rated for?”', 'It should be fixed to the maker’s spacing, and set back from the roof’s edges.'],
  ['“Which papers do I keep?”', 'The inspection certificate, the wiring diagram, the settings and the warranties, in your name.'],
  ['“Can I call two recent customers?”', 'Ones whose system has been through an outage are the most useful.'],
]

const breadcrumbs = buildBreadcrumbs([{ name: 'Home', path: '/' }, { name: 'Installer directory' }])
const parishName = (id: string) => PARISHES.find((p) => p.id === id)?.name ?? id
const date = (d: Date) => d.toLocaleDateString('en-JM', { day: 'numeric', month: 'short', year: 'numeric' })

export default async function InstallersPage({ searchParams }: { searchParams: Promise<{ parish?: string; service?: string }> }) {
  const { parish, service } = await searchParams
  const rows = await prisma.installer.findMany({ where: { status: 'published' }, orderBy: { name: 'asc' } }).catch(() => null)
  // Expired licences drop off at once, even before staff unpublish.
  const listed = (rows ?? []).filter((i) => !publishProblem(i))
  const shown = listed.filter((i) => (!parish || i.parishes.includes(parish)) && (!service || i.services.includes(service)))
  const services = [...new Set(listed.flatMap((i) => i.services))].sort()

  return (
    <div style={{ fontFamily: 'var(--font-body)', color: 'var(--ke-dark-text)', background: 'var(--ke-dark-bg)', minHeight: '100vh' }}>
      <JsonLd data={breadcrumbs} />
      <style>{CSS}</style>
      <Navbar />
      <main style={{ paddingTop: 64 }}>
        <section style={{ maxWidth: 1100, margin: '0 auto', padding: 'clamp(24px,7vw,72px) 20px 28px' }}>
          <h1 style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 'clamp(34px,6vw,56px)', lineHeight: 1.04, letterSpacing: '-.03em', color: 'var(--ke-ink-strong)', margin: '16px 0 0' }}>
            Licensed installers
          </h1>
          <p style={{ fontSize: 17, lineHeight: 1.65, color: 'rgb(var(--ke-text-rgb) / .72)', margin: '18px 0 0', maxWidth: 680 }}>
            {listed.length ? 'Every installer here showed us their electrical licence. We say what we checked and when. It isn’t a guarantee of their work, so get more than one quote.' : 'Nobody is listed until we have seen their electrical licence.'}
          </p>
        </section>
        <div style={{ maxWidth: 1100, margin: '0 auto', padding: '0 20px 80px', display: 'grid', gap: 16 }}>
          {listed.length > 0 && (
            <form className="ke-in-filters" method="get">
              <select name="parish" defaultValue={parish ?? ''} aria-label="Parish">
                <option value="">All parishes</option>
                {PARISHES.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
              <select name="service" defaultValue={service ?? ''} aria-label="Service">
                <option value="">All services</option>
                {services.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
              <button type="submit">Filter</button>
            </form>
          )}
          {rows === null ? (
            <CallbackRequest
              context="installers"
              title="The installer directory can’t load right now"
              reason="This is a problem on our side, not a sign there are no installers. Try again in a moment — or leave your number and we’ll put you in touch with a licensed installer for your parish."
              services={INSTALL_SERVICES}
              parish={parish}
              retryHref="/installers"
            />
          ) : listed.length === 0 ? (
            <CallbackRequest
              context="installers"
              title="No installers are listed yet"
              reason="We’re still checking the first ones. Tell us what you need and we’ll put you in touch with a licensed installer ourselves."
              services={INSTALL_SERVICES}
              parish={parish}
            />
          ) : shown.length === 0 ? (
            <p className="ke-in-empty">No listed installer matches that filter yet.</p>
          ) : (
            <ul className="ke-in-list">
              {shown.map((i) => (
                <li key={i.id}>
                  <div>
                    <h2>{i.name}</h2>
                    {i.business && <p className="ke-in-sub">{i.business}</p>}
                    <p className="ke-in-sub">{i.services.join(' · ')}</p>
                    <p className="ke-in-sub">Serves {i.parishes.length === 14 ? 'all parishes' : i.parishes.map(parishName).join(', ')}</p>
                  </div>
                  {(i.specialisms.length > 0 || i.qualifications.length > 0 || i.partnerships || i.availability) && (
                    <dl className="ke-in-profile" data-testid={`in-profile-${i.id}`}>
                      {i.specialisms.length > 0 && (<><dt>Specialisms</dt><dd>{i.specialisms.join(' · ')}</dd></>)}
                      {i.qualifications.length > 0 && (<><dt>Qualifications they told us about</dt><dd><ul>{i.qualifications.map((q) => <li key={q}>{q}</li>)}</ul><small>Stated by the installer — we check the licence, not these.</small></dd></>)}
                      {i.partnerships && (<><dt>Partnerships</dt><dd>{i.partnerships}</dd></>)}
                      <dt>Availability</dt>
                      <dd>{i.availability && availabilityCurrent(i.availabilityAt) ? <>{i.availability} <small>(confirmed {date(i.availabilityAt!)})</small></> : 'Not confirmed recently — ask them.'}</dd>
                    </dl>
                  )}
                  <div className="ke-in-licence">
                    <BadgeCheck size={16} aria-hidden /> {i.licenceType}
                    {i.licenceExpires && <> · valid to {date(i.licenceExpires)}</>}
                    <small>Licence seen by Kingston Energies, {date(i.verifiedAt!)}</small>
                  </div>
                  <div className="ke-in-contact">
                    {i.phone && <a href={`tel:${i.phone}`}><Phone size={14} aria-hidden /> {i.phone}</a>}
                    {i.email && <a href={`mailto:${i.email}`}><Mail size={14} aria-hidden /> Email</a>}
                    {i.website && <a href={i.website} target="_blank" rel="noopener noreferrer nofollow"><Globe size={14} aria-hidden /> Website</a>}
                    {i.portfolioUrl && <a href={i.portfolioUrl} target="_blank" rel="noopener noreferrer nofollow"><Images size={14} aria-hidden /> Past work</a>}
                  </div>
                </li>
              ))}
            </ul>
          )}
          <section className="ke-in-ask" aria-labelledby="in-ask">
            <h2 id="in-ask">What to ask any installer</h2>
            <dl>{ASK.map(([q, a]) => <div key={q}><dt>{q}</dt><dd>{a}</dd></div>)}</dl>
            <p><Link href="/guides/going-solar">The whole process, step by step</Link></p>
          </section>
          <p className="ke-in-fine" data-testid="in-no-ratings">We don’t show star ratings: we haven’t collected enough checked customer feedback to be fair. Ask each installer for two recent customers you can call.</p>
          <p className="ke-in-fine">Installers aren’t paid placements. To be listed, or to report a problem with a listing, <Link href="/contact">contact us</Link>.</p>
        </div>
      </main>
      <Footer />
    </div>
  )
}

const CSS = `
.ke-in-filters{display:flex;gap:8px;flex-wrap:wrap}
.ke-in-filters select,.ke-in-filters button{color-scheme:var(--ke-scheme);height:40px;border-radius:10px;border:1px solid rgb(var(--ke-fg-rgb) / .16);background:rgb(var(--ke-fg-rgb) / .04);color:var(--ke-ink-strong);font:inherit;font-size:14px;padding:0 12px}
.ke-in-filters button{background:var(--ke-green-500);color:#0d1714;font-weight:700;border:0;cursor:pointer}
.ke-in-empty{margin:0;padding:22px;border-radius:18px;background:rgb(var(--ke-fg-rgb) / .035);border:1px solid rgb(var(--ke-fg-rgb) / .08);color:var(--ke-ink-strong);line-height:1.6}
.ke-in-empty a,.ke-in-fine a{color:var(--ke-accent-text);font-weight:600}
.ke-in-list{list-style:none;margin:0;padding:0;display:grid;gap:12px}
.ke-in-list li{padding:20px;border-radius:18px;background:rgb(var(--ke-fg-rgb) / .035);border:1px solid rgb(var(--ke-fg-rgb) / .08);display:grid;gap:12px}
.ke-in-list h2{margin:0;font-family:var(--font-display);font-size:19px;color:var(--ke-ink-strong)}
.ke-in-sub{margin:4px 0 0;color:var(--ke-dark-text-muted);font-size:14px}
.ke-in-licence{display:flex;flex-wrap:wrap;gap:6px;align-items:center;color:var(--ke-accent-text);font-size:13.5px;font-weight:600}
.ke-in-licence small{width:100%;color:var(--ke-dark-text-muted);font-weight:400;font-size:12.5px}
.ke-in-contact{display:flex;gap:14px;flex-wrap:wrap}
.ke-in-contact a{display:inline-flex;gap:6px;align-items:center;color:var(--ke-ink-strong);text-decoration:none;font-size:14px;font-weight:600}
.ke-in-profile{margin:0;display:grid;grid-template-columns:max-content 1fr;gap:6px 14px;font-size:14px}
.ke-in-profile dt{color:var(--ke-dark-text-muted)}
.ke-in-profile dd{margin:0;color:var(--ke-ink-strong)}
.ke-in-profile ul{margin:0;padding-left:18px}
.ke-in-profile small{display:block;color:var(--ke-dark-text-muted);font-size:12.5px}
@media (max-width:560px){.ke-in-profile{grid-template-columns:1fr}.ke-in-profile dd{margin-bottom:6px}}
.ke-in-ask{margin:clamp(24px,5vw,48px) 0 16px}
.ke-in-ask h2{margin:0 0 20px;font-family:var(--font-display);font-weight:800;font-size:clamp(24px,3.4vw,34px);letter-spacing:-.025em;color:var(--ke-ink-strong)}
.ke-in-ask dl{display:grid;grid-template-columns:1fr 1fr;gap:22px 40px;margin:0 0 18px}
.ke-in-ask dt{font-family:var(--font-display);font-weight:700;font-size:17.5px;color:var(--ke-ink-strong)}
.ke-in-ask dd{margin:4px 0 0;font-size:15.5px;line-height:1.5}
.ke-root .ke-in-ask p a{color:var(--ke-accent-text);font-weight:600;text-decoration:underline;text-underline-offset:3px}
@media (max-width:700px){.ke-in-ask dl{grid-template-columns:1fr}}
.ke-in-fine{margin:0;color:var(--ke-dark-text-muted);font-size:12.5px}
`
