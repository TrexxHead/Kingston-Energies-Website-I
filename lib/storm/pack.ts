/**
 * Offline preparedness pack (audit §18.3): one self-contained HTML file —
 * no scripts, no external requests — built from what this browser has
 * saved. It opens on any phone or computer without the internet and
 * prints cleanly. Everything copied from a live source carries the time
 * it was retrieved and says plainly that it is a saved copy, not live.
 */

export const PACK_KEYS = {
  backup: 'ke-storm-ready-backup-v1',
  summary: 'ke-storm-ready-summary-v1',
  checklist: 'ke-storm-checklist',
  family: 'ke-storm-family-plan',
  shelters: 'ke-storm-shelters-v1',
  storms: 'ke-storm-active-v1',
} as const

export interface BackupSummary {
  savedAt: string
  outage: string
  runtime: string | null
  battery: string | null
  checks: { question: string; status: string; detail: string }[]
  plan: { priority: string; devices: string[]; neededWh: number; cumulativeWh: number; fits: string; blocked: string[] }[]
  devices: { name: string; watts: number | null; hoursPerDay: number | null; quantity: number; motor: boolean }[]
}

export interface SavedShelters {
  savedAt: string
  sources: { title: string; retrievedAt: string; url?: string | null }[]
  shelters: { name: string; parish: string; address?: string | null }[]
}

export interface SavedStorms {
  savedAt: string
  checkedAt: string
  attribution: string
  storms: { name: string; classificationLabel: string; windKmh: number | null; lastUpdate: string; movementText: string | null }[]
}

export interface FamilyPlanData {
  meetingPoint?: string
  outOfAreaContact?: string
  outOfAreaPhone?: string
  localContact?: string
  localPhone?: string
  medicalNotes?: string
  members?: string
}

export interface PackInput {
  generatedAt: Date
  summary: BackupSummary | null
  checklist: { items: { id: string; text: string; timingLabel: string }[]; checked: string[] }
  family: FamilyPlanData | null
  shelters: SavedShelters | null
  storms: SavedStorms | null
  directory: { name: string; description: string; phone?: string; url: string; source: string; lastReviewed: string }[]
  guidance: { h: string; items: string[] }[]
  official: { href: string; label: string }[]
}

const esc = (s: unknown) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
const when = (iso: string | Date) => {
  const d = typeof iso === 'string' ? new Date(iso) : iso
  return Number.isNaN(d.getTime()) ? 'unknown time' : d.toLocaleString('en-JM', { timeZone: 'America/Jamaica', dateStyle: 'medium', timeStyle: 'short' })
}
const n0 = (n: number) => Math.round(n).toLocaleString('en-JM')
const STATUS_WORD: Record<string, string> = { pass: 'OK', marginal: 'Borderline', fail: 'Does not meet', unknown: 'Unknown', needs_review: 'Needs review' }

export function buildPack(i: PackInput): string {
  const sec = (id: string, title: string, body: string) => `<section id="${id}"><h2>${esc(title)}</h2>${body}</section>`
  const none = (t: string) => `<p class="none">${esc(t)}</p>`
  const parts: string[] = []

  parts.push(
    sec(
      'official',
      'Official warnings — check these first',
      `<p class="warn">This pack is a <strong>saved copy</strong> made ${esc(when(i.generatedAt))}. It does not update. For current watches, warnings and which shelters are open, use the official sources or local radio.</p><ul>${i.official.map((o) => `<li><a href="${esc(o.href)}">${esc(o.label)}</a> — ${esc(o.href)}</li>`).join('')}</ul>`,
    ),
  )

  const dir = i.directory.map((d) => `<li><strong>${esc(d.name)}</strong>${d.phone ? ` — <a href="tel:${esc(d.phone)}">${esc(d.phone)}</a>` : ''}<br><span class="muted">${esc(d.description)} ${esc(d.url)} (source: ${esc(d.source)}, reviewed ${esc(d.lastReviewed)})</span></li>`).join('')
  parts.push(sec('contacts', 'Emergency contacts', `<ul>${dir}</ul>`))

  const f = i.family
  const fHas = f && Object.values(f).some((v) => typeof v === 'string' && v.trim())
  parts.push(
    sec(
      'family',
      'Household communication plan',
      fHas
        ? `<dl>${(
            [
              ['Household members', f!.members],
              ['Meeting point', f!.meetingPoint],
              ['Out-of-area contact', [f!.outOfAreaContact, f!.outOfAreaPhone].filter(Boolean).join(' — ')],
              ['Local contact', [f!.localContact, f!.localPhone].filter(Boolean).join(' — ')],
              ['Medical notes', f!.medicalNotes],
            ] as const
          )
            .map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v?.trim() || '—').replace(/\n/g, '<br>')}</dd>`)
            .join('')}</dl>`
        : none('No family plan saved in this browser. Fill one in under Storm Prep → Family plan, then make this pack again.'),
    ),
  )

  const s = i.summary
  if (s) {
    const dev = s.devices.length
      ? `<table><thead><tr><th>Device</th><th>Watts</th><th>Hours/day</th><th>Qty</th><th>Motor</th></tr></thead><tbody>${s.devices.map((d) => `<tr><td>${esc(d.name)}</td><td>${d.watts ?? '—'}</td><td>${d.hoursPerDay ?? '—'}</td><td>${d.quantity}</td><td>${d.motor ? 'Yes' : ''}</td></tr>`).join('')}</tbody></table>`
      : none('No devices saved.')
    const checks = s.checks.length ? `<ul>${s.checks.map((c) => `<li><strong>${esc(c.question)}</strong> ${esc(STATUS_WORD[c.status] ?? c.status)} — ${esc(c.detail)}</li>`).join('')}</ul>` : ''
    const plan = s.plan.length
      ? `<table><thead><tr><th>Keep running</th><th>Needs</th><th>With everything above</th><th>Fits?</th></tr></thead><tbody>${s.plan
          .map((p) => `<tr><td><strong>${esc(p.priority)}</strong><br><span class="muted">${esc(p.devices.join(', '))}</span></td><td>${n0(p.neededWh)} Wh</td><td>${n0(p.cumulativeWh)} Wh</td><td>${esc(p.fits)}${p.blocked.length ? `<br><span class="muted">${esc(p.blocked.join(', '))} can’t run on this output</span>` : ''}</td></tr>`)
          .join('')}</tbody></table><p class="muted">Switch things off from the bottom up when the battery runs low.</p>`
      : ''
    parts.push(
      sec(
        'backup',
        'Your backup power plan',
        `<p class="muted">Worked out ${esc(when(s.savedAt))} from the figures you entered. An estimate, not a guarantee.</p>${s.battery ? `<p><strong>Battery:</strong> ${esc(s.battery)}</p>` : ''}${s.runtime ? `<p><strong>Runs these devices for:</strong> ${esc(s.runtime)}</p>` : ''}<h3>For ${esc(s.outage)}</h3>${checks}<h3>Priority plan</h3>${plan || none('Add devices to see a plan.')}<h3>Saved equipment</h3>${dev}`,
      ),
    )
  } else parts.push(sec('backup', 'Your backup power plan', none('No backup plan saved in this browser yet. Fill in “How long will my backup last?” on Storm Ready, then make this pack again.')))

  const done = new Set(i.checklist.checked)
  const groups = new Map<string, typeof i.checklist.items>()
  for (const it of i.checklist.items) groups.set(it.timingLabel, [...(groups.get(it.timingLabel) ?? []), it])
  parts.push(
    sec(
      'checklist',
      `Preparation checklist (${i.checklist.items.filter((x) => done.has(x.id)).length} of ${i.checklist.items.length} done)`,
      [...groups.entries()].map(([g, items]) => `<h3>${esc(g)}</h3><ul class="check">${items.map((it) => `<li>${done.has(it.id) ? '☑' : '☐'} ${esc(it.text)}</li>`).join('')}</ul>`).join(''),
    ),
  )

  const sh = i.shelters
  parts.push(
    sec(
      'shelters',
      'Emergency shelters (saved copy)',
      sh && sh.shelters.length
        ? `<p class="warn">Retrieved ${esc(when(sh.savedAt))} — <strong>not live</strong>. Not every shelter opens for every storm; confirm with ODPEM or your parish council before you travel.</p><p class="muted">Source: ${sh.sources.map((x) => `${esc(x.title)} (read ${esc(x.retrievedAt)})`).join('; ')}</p><table><thead><tr><th>Shelter</th><th>Parish</th><th>Address</th></tr></thead><tbody>${sh.shelters.map((x) => `<tr><td>${esc(x.name)}</td><td>${esc(x.parish)}</td><td>${esc(x.address ?? '')}</td></tr>`).join('')}</tbody></table>`
        : none('No shelter list was saved. ODPEM announces which shelters are open before and during a storm — odpem.org.jm or local radio.'),
    ),
  )

  const st = i.storms
  parts.push(
    sec(
      'storms',
      'Storms when this pack was made',
      st
        ? `<p class="warn">As listed by ${esc(st.attribution)} at ${esc(when(st.checkedAt))} — <strong>this is not a current warning</strong>.</p>${st.storms.length ? `<ul>${st.storms.map((x) => `<li><strong>${esc(x.name)}</strong> — ${esc(x.classificationLabel)}${x.windKmh != null ? `, winds ${n0(x.windKmh)} km/h` : ''}${x.movementText ? `, ${esc(x.movementText)}` : ''} (update ${esc(when(x.lastUpdate))})</li>`).join('')}</ul>` : '<p>No active tropical storms or hurricanes were listed.</p>'}`
        : none('Storm information was not saved.'),
    ),
  )

  parts.push(
    sec(
      'guidance',
      'Safety guidance and product instructions',
      `${i.guidance.map((g) => `<h3>${esc(g.h)}</h3><ul>${g.items.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`).join('')}<h3>Your equipment</h3><p>Keep the maker’s manual for your battery, power station, generator or inverter with this pack — we don’t hold copies of manuals. Note its charging time and how to reset it.</p>`,
    ),
  )

  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Storm preparedness pack — ${esc(when(i.generatedAt))}</title><style>${PACK_CSS}</style></head><body><header><h1>Storm preparedness pack</h1><p>Kingston Energies · made ${esc(when(i.generatedAt))} · saved copy, works without internet</p><nav>${['official', 'contacts', 'family', 'backup', 'checklist', 'shelters', 'storms', 'guidance'].map((id) => `<a href="#${id}">${id[0].toUpperCase() + id.slice(1)}</a>`).join(' · ')}</nav></header><main>${parts.join('')}</main></body></html>`
}

const PACK_CSS = `body{font:17px/1.55 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;margin:0;background:#fff;color:#000}header,main{max-width:820px;margin:0 auto;padding:16px}header{border-bottom:3px solid #000}h1{margin:0 0 4px;font-size:28px}h2{font-size:22px;margin:28px 0 8px;border-bottom:2px solid #000;padding-bottom:4px}h3{font-size:18px;margin:16px 0 6px}a{color:#0645ad}nav a{margin-right:4px}.warn{background:#fff4c2;border:2px solid #000;padding:10px 12px}.none,.muted{color:#333}.none{font-style:italic}table{border-collapse:collapse;width:100%;font-size:15px}th,td{border:1px solid #000;padding:6px;text-align:left;vertical-align:top}ul.check{list-style:none;padding-left:0}dt{font-weight:700;margin-top:8px}dd{margin:0 0 0 0}@media print{nav{display:none}a{color:#000}section{break-inside:avoid-page}}`
