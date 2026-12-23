import Image from 'next/image'
import Link from 'next/link'
import { SITE_FAQ } from '@/lib/faqContent'

/** Who you are buying from, and the four questions people ask before they do. */
const ASK = ['delivery', 'payment', 'warranty', 'returns']
const QUESTIONS = SITE_FAQ.rows.flatMap((r) => r.faqItems).filter((q) => ASK.includes(q.id))

export default function AtTheTable() {
  return (
    <section className="kh-sec" aria-labelledby="table-title">
      <div className="kh-wrap kh-table">
        <figure>
          <Image src="/images/hero-market.jpg" alt="The Kingston Energies table at a pop-up, with power banks and price lists laid out" fill sizes="(max-width:900px) 100vw, 560px" quality={80} />
        </figure>
        <div>
          <h2 id="table-title" className="kh-h2">We started at a folding table</h2>
          <p className="kh-lead">Markets and pop-ups around Kingston, putting chargers in people’s hands. It is still us who answer when you call or WhatsApp.</p>
          <div className="kh-faq">
            {QUESTIONS.map((q) => (
              <details key={q.id}>
                <summary>{q.question}</summary>
                <p>{q.answer}</p>
              </details>
            ))}
          </div>
          <Link href="/faq" className="kh-more">More questions</Link>
        </div>
      </div>
    </section>
  )
}
