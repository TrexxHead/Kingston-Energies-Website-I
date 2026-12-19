import Reveal from '../../app/_design-system/Reveal'

const STATS = [
  { value: '14', suffix: '-day', gradient: 'var(--gradient-brand)', color: 'var(--color-primary)', label: 'RETURN WINDOW' },
  { value: 'J$10K', suffix: '', gradient: 'var(--gradient-brand)', color: 'var(--color-primary)', label: 'FREE DELIVERY OVER' },
  { value: '2', suffix: '×', gradient: 'var(--gradient-sun)', color: 'var(--ke-tone-orange)', label: 'FASTER CHARGING' },
  { value: '12', suffix: 'mo', gradient: 'var(--gradient-brand)', color: 'var(--color-primary)', label: 'MANUFACTURER WARRANTY' },
]

export default function Stats() {
  return (
    <section style={{ background: 'var(--color-page)', color: 'var(--color-text)', padding: '96px 0' }}>
      <Reveal
        className="kp-4col"
        style={{ maxWidth: 1140, margin: '0 auto', padding: '0 32px', display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 32 }}
      >
        {STATS.map((s) => (
          <div key={s.label}>
            <div style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 56, letterSpacing: '-.03em', lineHeight: 1 }}>
              <span
                style={{
                  background: s.gradient,
                  WebkitBackgroundClip: 'text',
                  backgroundClip: 'text',
                  WebkitTextFillColor: 'transparent',
                  color: s.color,
                }}
              >
                {s.value}
              </span>
              <span style={{ color: s.color, fontSize: s.suffix === 'mo' ? 28 : undefined }}>{s.suffix}</span>
            </div>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: 11, letterSpacing: '.24em', color: 'var(--color-text-muted)', marginTop: 12 }}>
              {s.label}
            </div>
          </div>
        ))}
      </Reveal>
    </section>
  )
}
