import { SERVICES, STATUS_LABEL, STATUS_MEANING, type ServiceId, type ServiceStatus } from '@/lib/serviceStatus'

const TONE: Record<ServiceStatus, { bg: string; fg: string; dot: string }> = {
  available: { bg: 'rgba(163,214,50,.14)', fg: 'var(--ke-tone-green)', dot: '#a3d632' },
  free_tool: { bg: 'rgba(53,198,172,.14)', fg: 'var(--ke-tone-teal)', dot: '#35c6ac' },
  pilot: { bg: 'rgba(84,183,245,.14)', fg: 'var(--ke-tone-blue)', dot: '#54b7f5' },
  coming_soon: { bg: 'rgba(244,185,66,.14)', fg: 'var(--ke-tone-amber)', dot: '#f4b942' },
  in_development: { bg: 'rgb(var(--ke-fg-rgb) / .08)', fg: 'rgb(var(--ke-text-rgb) / .8)', dot: 'rgb(var(--ke-text-rgb) / .6)' },
}

/**
 * Status pill for a service, read from lib/serviceStatus.ts. The label is
 * text (not colour alone); `explain` adds the one-line meaning beneath it.
 */
export default function ServiceStatusBadge({ id, explain = false, light = false }: { id: ServiceId; explain?: boolean; light?: boolean }) {
  const s = SERVICES[id].status
  const t = TONE[s]
  return (
    <span style={{ display: 'inline-grid', gap: 4 }} data-service-status={s}>
      <span
        style={{
          display: 'inline-flex', alignItems: 'center', gap: 7, width: 'fit-content', padding: '4px 11px', borderRadius: 999,
          background: light ? 'var(--color-primary-soft)' : t.bg, color: light ? 'var(--color-primary-strong)' : t.fg,
          fontFamily: 'var(--font-mono)', fontSize: 11, letterSpacing: '.08em', textTransform: 'uppercase', fontWeight: 600,
        }}
      >
        <span aria-hidden style={{ width: 7, height: 7, borderRadius: 999, background: t.dot }} />
        {STATUS_LABEL[s]}
      </span>
      {explain && <span style={{ fontSize: 12.5, color: light ? 'var(--color-text-muted)' : 'rgb(var(--ke-text-rgb) / .65)' }}>{STATUS_MEANING[s]}</span>}
    </span>
  )
}
