import { designFor } from '@/lib/vehicles/designs'
import { photoMatch, yearsOf } from '@/lib/vehicles/carPhotos'
import { BODY_LABEL, type BodyStyle } from '@/lib/vehicles/vehicle'

/** Says what the car picture shows: this model, or a typical body shape. */
export default function DesignNote({ make, model, year, bodyStyle, look }: { make?: string; model?: string; year?: number; bodyStyle: BodyStyle; look?: string }) {
  const m = photoMatch(make, model, year, bodyStyle, look)
  const style = { color: 'var(--ke-dark-text-muted)', fontSize: 12, lineHeight: 1.5, margin: 0, textAlign: 'center' as const }
  if (m.kind === 'body')
    return (
      <p style={style} data-testid="design-note">
        A typical {BODY_LABEL[bodyStyle].toLowerCase()}, not your model{make && model ? `. We don’t have a picture of the ${year ? `${year} ` : ''}${make} ${model} yet` : ''}.
      </p>
    )
  const d = designFor(make, model, year ?? m.car.yearFrom)
  const title = `${m.car.make} ${m.car.model}, ${yearsOf(m.car)}`
  if (!d) return <p style={style} data-testid="design-note">{title}. Computer-made picture; trim and wheels can differ.</p>
  return (
    <details style={style} data-testid="design-note">
      <summary style={{ cursor: 'pointer', listStylePosition: 'inside' }}>{title}. Computer-made picture; size and sources</summary>
      <p style={{ ...style, marginTop: 4 }}>
        {d.lengthMm.toLocaleString('en-JM')} × {d.widthMm.toLocaleString('en-JM')} × {d.heightMm.toLocaleString('en-JM')} mm, {d.wheelbaseMm.toLocaleString('en-JM')} mm wheelbase{d.tyre ? `, ${d.tyre} tyres` : ''}. Trim and wheels can differ from yours. Sources:{' '}
        {d.sources.map((u, i) => (
          <span key={u}>
            {i > 0 && ', '}
            <a href={u} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--ke-accent-text)' }}>
              {new URL(u).hostname.replace(/^www\./, '')}
            </a>
          </span>
        ))}
      </p>
    </details>
  )
}
