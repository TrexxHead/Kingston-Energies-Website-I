'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'

const TABS = [
  { href: '/hub/storm-prep', label: 'Dashboard' },
  { href: '/hub/storm-prep/command-centre', label: 'Command centre' },
  { href: '/hub/storm-prep/checklist', label: 'Checklist' },
  { href: '/hub/storm-prep/outage', label: 'Outage' },
  { href: '/hub/storm-prep/recover', label: 'Recover' },
  { href: '/hub/storm-prep/energy-budget', label: 'Energy budget' },
  { href: '/hub/storm-prep/brownout', label: 'Brownout' },
  { href: '/hub/storm-prep/solar', label: 'Solar' },
  { href: '/hub/storm-prep/generator', label: 'Generator' },
  { href: '/hub/storm-prep/build-my-system', label: 'Build my system' },
  { href: '/hub/storm-prep/my-resources', label: 'Supplies' },
  { href: '/hub/storm-prep/directory', label: 'Directory' },
  { href: '/hub/storm-prep/scenarios', label: 'Scenarios' },
  { href: '/hub/storm-prep/appliance-label', label: 'Read a label' },
  { href: '/hub/storm-prep/family-plan', label: 'Family plan' },
  { href: '/hub/storm-prep/resources', label: 'Shop' },
]

export default function StormPrepSubNav() {
  const pathname = usePathname()
  return (
    <nav
      aria-label="Storm prep sections"
      style={{
        display: 'flex',
        gap: 8,
        marginBottom: 18,
        overflowX: 'auto',
        flexWrap: 'nowrap',
        paddingBottom: 4,
        // Native momentum scroll on iOS, and a scrollbar that doesn't
        // permanently claim 17px of vertical space on desktop.
        WebkitOverflowScrolling: 'touch',
        scrollbarWidth: 'thin',
      }}
    >
      {TABS.map((t) => {
        const active = pathname === t.href
        return (
          <Link
            key={t.href}
            href={t.href}
            aria-current={active ? 'page' : undefined}
            style={{
              padding: '8px 16px',
              borderRadius: 999,
              fontFamily: 'var(--font-display)',
              fontWeight: 600,
              fontSize: 13,
              textDecoration: 'none',
              whiteSpace: 'nowrap',
              flexShrink: 0,
              border: active ? '1.5px solid var(--ke-green-500)' : '1.5px solid var(--color-border)',
              background: active ? 'var(--color-primary-soft)' : 'var(--color-surface)',
              color: active ? 'var(--color-primary-strong)' : 'var(--color-text-muted)',
            }}
          >
            {t.label}
          </Link>
        )
      })}
    </nav>
  )
}
