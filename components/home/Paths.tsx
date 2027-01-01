import Image from 'next/image'
import Link from 'next/link'

/** The three bigger jobs people bring us, each opening the tool that starts it. */
const PATHS = [
  { href: '/solar/design', img: '/images/energy/home-day.webp', title: 'Put the sun on the bill', text: 'Design panels, inverter and battery from what you use now, and see what it could save. Installation isn’t open yet, so plan now and we’ll tell you when it is.', cta: 'Design a system', wide: true },
  { href: '/bill-explainer', img: null, title: 'Why did my bill jump?', text: 'Enter two JPS bills, or photograph them. See how much was usage, how much was fuel and rates.', cta: 'Explain my bill' },
  { href: '/garage', img: '/images/energy/charging.webp', title: 'Driving electric here', text: 'What your car costs to run, what charging at home needs, and which chargers fit its plug.', cta: 'Add my car' },
]

export default function Paths() {
  return (
    <section className="kh-sec" aria-labelledby="paths-title">
      <div className="kh-wrap">
        <h2 id="paths-title" className="kh-h2">Bigger than a power bank</h2>
        <div className="kh-paths">
          {PATHS.map((p) => (
            <Link key={p.href} href={p.href} className={`kh-path${p.wide ? ' is-wide' : ''}${p.img ? '' : ' is-plain'}`} data-ke-mode={p.img ? 'dark' : undefined}>
              {p.img && <Image src={p.img} alt="" fill sizes={p.wide ? '(max-width:900px) 100vw, 1200px' : '(max-width:900px) 100vw, 600px'} quality={76} />}
              <span className="kh-path-txt">
                <strong>{p.title}</strong>
                <span>{p.text}</span>
                <em>{p.cta}</em>
              </span>
            </Link>
          ))}
        </div>
      </div>
    </section>
  )
}
