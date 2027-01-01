'use client'

import { useEffect, useState } from 'react'
import type { FaqSectionData } from '@/lib/faqContent'

/** The FAQ as a searchable list. Each question can be linked to (/faq#returns) and opens when it is. */
export default function FaqBrowser({ data }: { data: FaqSectionData }) {
  const [q, setQ] = useState('')
  const [open, setOpen] = useState('')
  useEffect(() => {
    const read = () => setOpen(location.hash.slice(1))
    read()
    window.addEventListener('hashchange', read)
    return () => window.removeEventListener('hashchange', read)
  }, [])
  const words = q.toLowerCase().split(/\s+/).filter(Boolean)
  const hit = (t: string) => words.every((w) => t.toLowerCase().includes(w))
  const groups = data.rows.map((r) => ({ ...r, faqItems: r.faqItems.filter((i) => hit(`${i.question} ${i.answer}`)) })).filter((r) => r.faqItems.length)
  return (
    <div className="ke-faq">
      <style>{CSS}</style>
      <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search questions" aria-label="Search questions" />
      {groups.map((g) => (
        <section key={g.id} aria-labelledby={`fq-${g.id}`}>
          <h2 id={`fq-${g.id}`}>{g.title}</h2>
          {g.faqItems.map((i) => (
            <details key={i.id} id={i.id} open={open === i.id || words.length > 0 || undefined}>
              <summary>{i.question}</summary>
              <p>{i.answer}</p>
            </details>
          ))}
        </section>
      ))}
      {groups.length === 0 && <p role="status">Nothing matches “{q}”. Ask us below and we’ll answer it directly.</p>}
    </div>
  )
}

const CSS = `
.ke-faq{max-width:760px;margin:0 auto}
.ke-faq input{width:100%;height:54px;padding:0 20px;border-radius:999px;border:1.5px solid rgb(var(--ke-fg-rgb) / .3);background:var(--ke-dark-card);color:var(--ke-ink-strong);font-size:16px}
.ke-faq h2{font-family:var(--font-display);font-weight:700;font-size:24px;letter-spacing:-.02em;margin:44px 0 10px;color:var(--ke-ink-strong)}
.ke-faq details{border-top:1px solid rgb(var(--ke-fg-rgb) / .14);scroll-margin-top:90px}
.ke-faq section details:last-child{border-bottom:1px solid rgb(var(--ke-fg-rgb) / .14)}
.ke-faq summary{padding:17px 0;font-family:var(--font-display);font-weight:600;font-size:17px;color:var(--ke-ink-strong);cursor:pointer}
.ke-faq p{margin:0 0 20px;font-size:16px;line-height:1.65;color:rgb(var(--ke-text-rgb) / .84);max-width:40em}
`
