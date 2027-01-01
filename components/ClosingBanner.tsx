import Link from 'next/link'
import { ArrowRight } from 'lucide-react'

interface Action { href: string; label: string }

/** The last thing on a page: one line and one clear button, always light text on the deep blue. */
export default function ClosingBanner({ title, text, primary, secondary }: { title: string; text?: string; primary: Action; secondary?: Action }) {
  return (
    <section className="ke-root ke-close" data-ke-mode="dark">
      <style>{CSS}</style>
      <div>
        <h2>{title}</h2>
        {text && <p>{text}</p>}
        <div className="ke-close-acts">
          <Link href={primary.href} className="is-main">{primary.label} <ArrowRight size={17} aria-hidden /></Link>
          {secondary && <Link href={secondary.href}>{secondary.label}</Link>}
        </div>
      </div>
    </section>
  )
}

const CSS = `
.ke-close{background:var(--gradient-deep)}
.ke-close>div{max-width:1240px;margin:0 auto;padding:clamp(48px,8vw,104px) var(--ke-gutter);text-align:center}
.ke-close h2{margin:0;font-family:var(--font-display);font-weight:800;font-size:clamp(30px,5vw,56px);letter-spacing:-.025em;line-height:1.05;color:#fff;text-wrap:balance}
.ke-close p{margin:16px auto 0;max-width:34em;font-size:17px;line-height:1.55;color:rgb(255 255 255 / .86)}
.ke-close-acts{display:flex;flex-wrap:wrap;justify-content:center;gap:12px;margin-top:28px}
.ke-root .ke-close-acts a,.ke-root.ke-close .ke-close-acts a{display:inline-flex;align-items:center;gap:8px;min-height:52px;padding:0 26px;border-radius:999px;border:1.5px solid rgb(255 255 255 / .55);color:#fff;font-family:var(--font-display);font-weight:700;font-size:15.5px;text-decoration:none}
.ke-root.ke-close .ke-close-acts a.is-main{background:#fff;border-color:#fff;color:#14201c}
`
