import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { NEEDS } from '@/lib/customerNeeds'

/** "What can we help you with today?" — navigate by the problem, not by product names (audit §3.2). */
export default function Needs() {
  return (
    <section id="ke-needs" aria-labelledby="ke-needs-title" className="ke-needs">
      <style>{CSS}</style>
      <div className="ke-needs-inner">
        <div className="ke-needs-over">START HERE</div>
        <h2 id="ke-needs-title">What can we help you with today?</h2>
        <ul>
          {NEEDS.map((n) => (
            <li key={n.label}>
              <Link href={n.href}>
                <span className="ke-needs-icon" aria-hidden><n.Icon size={20} /></span>
                <span className="ke-needs-text">
                  <strong>{n.label}</strong>
                  <small>{n.blurb}</small>
                </span>
                <ArrowRight size={16} aria-hidden className="ke-needs-arrow" />
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

const CSS = `
.ke-needs{background:var(--ke-dark-bg);padding:72px 0 40px;scroll-margin-top:72px}
.ke-needs-inner{max-width:1200px;margin:0 auto;padding:0 32px}
.ke-needs-over{font-family:var(--font-mono);font-size:12px;letter-spacing:.3em;color:var(--ke-accent-text)}
.ke-needs h2{font-family:var(--font-display);font-weight:800;font-size:clamp(28px,4vw,44px);letter-spacing:-.02em;color:var(--ke-ink-strong);margin:12px 0 26px}
.ke-needs ul{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}
.ke-needs a{display:flex;align-items:center;gap:14px;height:100%;min-height:76px;padding:16px;border-radius:18px;background:rgb(var(--ke-fg-rgb) / .04);border:1px solid rgb(var(--ke-fg-rgb) / .1);text-decoration:none;transition:border-color .2s,background .2s}
.ke-needs a:hover{border-color:var(--ke-green-400);background:rgba(163,214,50,.06)}
.ke-needs a:focus-visible{outline:2px solid var(--ke-green-400);outline-offset:2px}
.ke-needs-icon{display:grid;place-items:center;flex:none;width:40px;height:40px;border-radius:12px;background:rgba(163,214,50,.12);color:var(--ke-accent-text)}
.ke-needs-text{flex:1;display:grid;gap:2px}
.ke-needs-text strong{color:var(--ke-ink-strong);font-size:15px}
.ke-needs-text small{color:rgb(var(--ke-text-rgb) / max(.62, var(--ke-text-min-a)));font-size:12.5px;line-height:1.35}
.ke-needs-arrow{color:rgb(var(--ke-text-rgb) / max(.4, var(--ke-text-min-a)));flex:none}
@media (max-width:1000px){.ke-needs ul{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media (max-width:560px){.ke-needs{padding:48px 0 24px}.ke-needs-inner{padding:0 16px}.ke-needs ul{grid-template-columns:1fr;gap:8px}.ke-needs a{min-height:64px;padding:12px 14px}}
`
