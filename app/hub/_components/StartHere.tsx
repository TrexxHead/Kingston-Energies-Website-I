import Link from 'next/link'
import { Check } from 'lucide-react'
import { hubCard } from './ui'

export interface Step { done: boolean; title: string; body: string; href: string }

const TILES = [
  { href: '/shop', label: 'Shop', img: '/images/powerbank-hand.jpg' },
  { href: '/my-energy', label: 'My energy', img: '/images/energy/home-day.webp' },
  { href: '/garage', label: 'My cars', img: '/images/energy/charging.webp' },
  { href: '/hub/storm-prep', label: 'Storm prep', img: '/images/energy/storm.webp' },
]

/** The four places people go from here, then what is left to set up (hidden once it is all done). */
export default function StartHere({ steps }: { steps: Step[] }) {
  const left = steps.filter((s) => !s.done).length
  return (
    <>
      <style>{CSS}</style>
      <nav aria-label="Go to" className="ke-sh">
        {TILES.map((t) => (
          <Link key={t.href} href={t.href}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={t.img} alt="" />
            <strong>{t.label}</strong>
          </Link>
        ))}
      </nav>
      {left > 0 && (
        <section style={{ ...hubCard, marginBottom: 16 }} aria-labelledby="sh-h">
          <h2 id="sh-h" className="ke-sh-h">{left === steps.length ? 'Get set up' : `${left} thing${left === 1 ? '' : 's'} left to set up`}</h2>
          <ol className="ke-sh-steps">
            {steps.map((s) => (
              <li key={s.href} data-done={s.done}>
                <span aria-hidden>{s.done && <Check size={16} />}</span>
                {s.done ? <div><strong>{s.title}</strong><small>Done</small></div> : <Link href={s.href}><strong>{s.title}</strong><small>{s.body}</small></Link>}
              </li>
            ))}
          </ol>
        </section>
      )}
    </>
  )
}

const CSS = `
.ke-sh{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin-bottom:16px}
.ke-root .ke-sh a{color:var(--color-text);text-decoration:none}
.ke-sh img{display:block;width:100%;aspect-ratio:16/10;object-fit:cover;border-radius:16px}
.ke-sh strong{display:block;margin-top:8px;font-family:var(--font-display);font-weight:700;font-size:16px}
.ke-sh-h{margin:0 0 6px;font-family:var(--font-display);font-weight:700;font-size:19px;letter-spacing:-.01em}
.ke-sh-steps{list-style:none;margin:0;padding:0}
.ke-sh-steps li{display:grid;grid-template-columns:26px 1fr;gap:12px;align-items:center;border-top:1px solid var(--color-border)}
.ke-sh-steps li:first-child{border-top:0}
.ke-sh-steps li>span{display:grid;place-items:center;width:26px;height:26px;border-radius:50%;border:2px solid var(--color-border)}
.ke-sh-steps li[data-done=true]>span{background:var(--ke-green-400);border-color:var(--ke-green-400);color:#06210f}
.ke-root .ke-sh-steps a,.ke-sh-steps li>div{display:block;padding:13px 0;color:var(--color-text);text-decoration:none}
.ke-sh-steps strong{display:block;font-size:15.5px}
.ke-sh-steps a strong{text-decoration:underline;text-decoration-thickness:1px;text-underline-offset:4px}
.ke-sh-steps small{display:block;margin-top:2px;font-size:14px;color:var(--color-text-muted)}
@media (max-width:640px){.ke-sh{grid-template-columns:1fr 1fr;gap:14px 12px}}
`
