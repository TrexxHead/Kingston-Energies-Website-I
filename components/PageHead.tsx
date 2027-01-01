import type { ReactNode } from 'react'

/** Title, one line and (optionally) a photo: the top of a plain information page. */
export default function PageHead({ title, children, img, alt = '', position = 'center' }: { title: string; children?: ReactNode; img?: string; alt?: string; position?: string }) {
  return (
    <header className={`ke-ph${img ? ' has-img' : ''}`}>
      <style>{CSS}</style>
      <div>
        <h1>{title}</h1>
        {children}
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {img && <img src={img} alt={alt} style={{ objectPosition: position }} fetchPriority="high" />}
    </header>
  )
}

const CSS = `
.ke-ph{max-width:1160px;margin:0 auto;padding:calc(64px + clamp(24px,6vw,72px)) var(--ke-gutter) clamp(24px,4vw,44px)}
.ke-ph.has-img{display:grid;grid-template-columns:1fr 1fr;gap:clamp(24px,5vw,72px);align-items:center}
.ke-ph h1{margin:0;font-family:var(--font-display);font-weight:800;font-size:clamp(36px,6vw,64px);letter-spacing:-.035em;line-height:1.03;color:var(--ke-ink-strong);text-wrap:balance}
.ke-ph p{margin:14px 0 0;max-width:34em;font-size:18px;line-height:1.55}
.ke-ph>img{width:100%;aspect-ratio:3/2;object-fit:cover;border-radius:24px}
.ke-ph-acts{display:flex;flex-wrap:wrap;gap:10px;margin-top:22px}
.ke-root .ke-ph-acts a{display:inline-flex;align-items:center;min-height:50px;padding:0 24px;border-radius:999px;border:1.5px solid rgb(var(--ke-fg-rgb) / .28);color:var(--ke-ink-strong);font-family:var(--font-display);font-weight:700;font-size:15.5px;text-decoration:none}
.ke-root .ke-ph-acts a.is-main{background:var(--color-primary);border-color:var(--color-primary);color:var(--color-primary-contrast)}
@media (max-width:820px){.ke-ph.has-img{grid-template-columns:1fr}.ke-ph.has-img>img{aspect-ratio:16/10}}
`
