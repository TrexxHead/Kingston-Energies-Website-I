import { SERVICES, STATUS_LABEL, STATUS_MEANING, type ServiceId, type ServiceStatus } from '@/lib/serviceStatus'

const TONE: Record<ServiceStatus, { bg: string; fg: string; dot: string }> = {
  available: { bg: 'rgba(163,214,50,.14)', fg: '#c7ec6e', dot: '#a3d632' },
  free_tool: { bg: 'rgba(53,198,172,.14)', fg: '#7fe3d0', dot: '#35c6ac' },
  pilot: { bg: 'rgba(84,183,245,.14)', fg: '#9cd5fa', dot: '#54b7f5' },
  coming_soon: { bg: 'rgba(244,185,66,.14)', fg: '#f7cd78', dot: '#f4b942' },
  in_development: { bg: 'rgba(255,255,255,.08)', fg: 'rgba(234,242,236,.8)', dot: 'rgba(234,242,236,.6)' },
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
          background: light ? 'var(--ke-green-50, #eef7e6)' : t.bg, color: light ? 'var(--ke-green-700, #2f5f12)' : t.fg,
          fontFamily: 'var(--font-mono)', fontSize: 11, letterSpacing: '.08em', textTransform: 'uppercase', fontWeight: 600,
        }}
      >
        <span aria-hidden style={{ width: 7, height: 7, borderRadius: 999, background: t.dot }} />
        {STATUS_LABEL[s]}
      </span>
      {explain && <span style={{ fontSize: 12.5, color: light ? 'var(--color-text-muted)' : 'rgba(234,242,236,.65)' }}>{STATUS_MEANING[s]}</span>}
    </span>
  )
}
