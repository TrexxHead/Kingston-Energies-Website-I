'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'

const P = '/hub/storm-prep'
const GROUPS: { id: string; label: string; pages: [href: string, label: string][] }[] = [
  { id: 'before', label: 'Before', pages: [[`${P}/checklist`, 'Checklist'], [`${P}/my-resources`, 'Supplies'], [`${P}/family-plan`, 'Family plan'], [`${P}/directory`, 'Who to call'], [`${P}/resources`, 'Things to buy']] },
  { id: 'during', label: 'During', pages: [[`${P}/outage`, 'Light gone'], [`${P}/energy-budget`, 'Make it last'], [`${P}/brownout`, 'Brownout'], [`${P}/command-centre`, 'Command centre']] },
  { id: 'after', label: 'After', pages: [[`${P}/recover`, 'Getting back to normal']] },
  { id: 'tools', label: 'Work it out', pages: [[`${P}/generator`, 'Generator size'], [`${P}/solar`, 'Recharge by sun'], [`${P}/scenarios`, 'Cutting back'], [`${P}/build-my-system`, 'Build my system'], [`${P}/appliance-label`, 'Read a label']] },
]
const groupOf = (path: string) => GROUPS.find((g) => g.pages.some(([h]) => h === path))?.id

/** Fifteen pages under four plain headings, all reachable without sideways scrolling. */
export default function StormPrepSubNav({ start = 'before' }: { start?: string }) {
  const pathname = usePathname()
  const here = groupOf(pathname)
  const [open, setOpen] = useState(here ?? start)
  useEffect(() => { setOpen(here ?? start) }, [here, start])
  const group = GROUPS.find((g) => g.id === open)!
  return (
    <nav aria-label="Storm prep sections" className="ke-sn">
      <style>{CSS}</style>
      {here && <Link href={P} className="ke-sn-back">← Storm prep</Link>}
      <div className="ke-sn-g">
        {GROUPS.map((g) => <button key={g.id} type="button" aria-expanded={g.id === open} onClick={() => setOpen(g.id)}>{g.label}</button>)}
      </div>
      <ul>
        {group.pages.map(([href, label]) => <li key={href}><Link href={href} aria-current={pathname === href ? 'page' : undefined}>{label}</Link></li>)}
      </ul>
    </nav>
  )
}

const CSS = `
.ke-sn{margin-bottom:18px}
.ke-root .ke-sn-back{display:inline-flex;align-items:center;min-height:36px;margin-bottom:6px;font-size:14.5px;font-weight:600;color:var(--color-primary-strong);text-decoration:none}
.ke-sn-g{display:grid;grid-template-columns:repeat(4,1fr);gap:2px;padding:4px;border-radius:14px;background:rgb(var(--ke-fg-rgb) / .07)}
.ke-sn-g button{min-height:42px;padding:0 6px;border:0;border-radius:11px;background:none;color:var(--color-text);font-family:var(--font-display);font-weight:600;font-size:14.5px;white-space:nowrap;cursor:pointer}
.ke-sn-g button[aria-expanded=true]{background:var(--color-surface);color:var(--color-text);box-shadow:0 1px 4px rgb(0 0 0 / .14)}
.ke-sn ul{display:flex;flex-wrap:wrap;gap:8px;list-style:none;margin:10px 0 0;padding:0}
.ke-root .ke-sn li a{display:inline-flex;align-items:center;min-height:40px;padding:0 15px;border-radius:999px;border:1.5px solid var(--color-border);background:var(--color-surface);color:var(--color-text);font-weight:600;font-size:14px;text-decoration:none}
.ke-root .ke-sn li a[aria-current]{border-color:var(--ke-green-500);background:var(--color-primary-soft);color:var(--color-primary-strong)}
@media (max-width:420px){.ke-sn-g button{font-size:13.5px;padding:0 2px}}
`
