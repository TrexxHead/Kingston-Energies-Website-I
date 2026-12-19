import Link from 'next/link'
import Image from 'next/image'
import { ArrowRight, Compass } from 'lucide-react'

/**
 * Homepage hero (audit §3.1). Keeps "Energy, refined." and says what you can
 * actually do here; two primary actions (shop / energy tools) plus a "help me
 * find what I need" shortcut. The showcase cross-fades through what the
 * business covers — portable power, backup, solar, EVs and the energy
 * dashboard — in pure CSS: no script, a static first slide when motion is
 * reduced or animation is unavailable.
 */
const SLIDES = [
  { src: '/images/charmast-1.jpg', alt: 'Charmast power bank charging a phone', caption: 'Portable power', sub: 'Power banks, chargers and cables', fit: 'contain' as const },
  { src: '/images/energy/outage.webp', alt: 'A home with its lights on during a neighbourhood outage', caption: 'Backup power', sub: 'Keep the essentials on when JPS goes', fit: 'cover' as const },
  { src: '/images/energy/rooftop.webp', alt: 'Solar panels on a Jamaican rooftop', caption: 'Residential solar', sub: 'Design a system from your bill', fit: 'cover' as const },
  { src: '/images/energy/charging.webp', alt: 'An electric car charging at home', caption: 'Electric vehicles', sub: 'Running costs, home charging, chargers', fit: 'cover' as const },
]

export default function Hero() {
  const n = SLIDES.length + 1
  return (
    <section className="ke-hero" data-ke-mode="dark" aria-labelledby="ke-hero-title">
      <style>{CSS(n)}</style>
      <div className="ke-hero-grid" aria-hidden />
      <div className="ke-hero-glow" aria-hidden />

      <div className="ke-hero-inner">
        <div className="ke-hero-copy">
          <div className="ke-hero-over">KINGSTON&nbsp;ENERGIES</div>
          <h1 id="ke-hero-title">
            Energy,{' '}
            <span className="ke-hero-grad">refined.</span>
          </h1>
          <p className="ke-hero-lead">Smarter power for everyday life in Jamaica.</p>
          <p className="ke-hero-sub">
            Shop dependable charging, understand your electricity bill, explore solar and prepare for the unexpected.
          </p>
          <div className="ke-hero-ctas">
            <Link href="/shop" className="ke-hero-btn">
              Shop power solutions <ArrowRight size={17} aria-hidden />
            </Link>
            <Link href="/tools" className="ke-hero-btn ghost">
              Explore energy tools
            </Link>
          </div>
          <a href="#ke-needs" className="ke-hero-help">
            <Compass size={15} aria-hidden /> Help me find what I need
          </a>
        </div>

        <figure className="ke-hero-show" aria-label="What Kingston Energies covers">
          {SLIDES.map((s, i) => (
            <div key={s.src} className="ke-hero-slide" style={{ animationDelay: `${i * 4}s` }}>
              <Image src={s.src} alt={s.alt} fill sizes="(max-width: 900px) 92vw, 520px" priority={i === 0} style={{ objectFit: s.fit, background: s.fit === 'contain' ? '#0f1d18' : undefined }} />
              <figcaption>
                <strong>{s.caption}</strong>
                <span>{s.sub}</span>
              </figcaption>
            </div>
          ))}
          <div className="ke-hero-slide" style={{ animationDelay: `${SLIDES.length * 4}s` }}>
            <div className="ke-hero-dash" role="img" aria-label="Preview of the My Energy dashboard: your figures appear once you add your bill">
              {['Monthly use', 'Electricity cost', 'Backup hours', 'Storm ready'].map((l) => (
                <div key={l}>
                  <small>{l}</small>
                  <b>—</b>
                </div>
              ))}
            </div>
            <figcaption>
              <strong>Your energy, at a glance</strong>
              <span>Figures appear once you add your bill</span>
            </figcaption>
          </div>
        </figure>
      </div>
    </section>
  )
}

const CSS = (n: number) => `
.ke-hero{position:relative;overflow:hidden;background:linear-gradient(180deg,var(--ke-dark-bg) 0%,#10201c 55%,var(--ke-dark-bg) 100%)}
.ke-hero-grid{position:absolute;inset:0;pointer-events:none;background-image:linear-gradient(rgb(var(--ke-fg-rgb) / .035) 1px,transparent 1px),linear-gradient(90deg,rgb(var(--ke-fg-rgb) / .035) 1px,transparent 1px);background-size:88px 88px;-webkit-mask-image:radial-gradient(ellipse 70% 60% at 50% 42%,#000 30%,transparent 75%);mask-image:radial-gradient(ellipse 70% 60% at 50% 42%,#000 30%,transparent 75%)}
.ke-hero-glow{position:absolute;left:50%;top:40%;width:900px;height:900px;transform:translate(-50%,-50%);border-radius:50%;pointer-events:none;background:radial-gradient(circle,rgba(147,201,63,.156) 0%,rgba(41,171,226,.06) 40%,transparent 68%);filter:blur(46px)}
.ke-hero-inner{position:relative;max-width:1200px;margin:0 auto;padding:128px 32px 72px;display:grid;grid-template-columns:1.05fr .95fr;gap:48px;align-items:center;min-height:min(100vh,860px)}
.ke-hero-over{font-family:var(--font-mono);font-size:12px;letter-spacing:.34em;color:var(--ke-accent-text);animation:keUp .8s var(--ease-out) both}
.ke-hero h1{font-family:var(--font-display);font-weight:800;font-size:clamp(48px,7.4vw,88px);line-height:.98;letter-spacing:-.03em;color:var(--ke-ink-strong);margin:20px 0 0;animation:keUp .9s var(--ease-out) .12s both}
.ke-hero-grad{background:var(--gradient-brand);-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent;color:var(--ke-green-400)}
.ke-hero-lead{font-family:var(--font-display);font-weight:600;font-size:clamp(19px,2.2vw,23px);color:var(--ke-ink-strong);margin:22px 0 0;animation:keUp .9s var(--ease-out) .2s both}
.ke-hero-sub{font-size:17px;line-height:1.6;color:rgb(var(--ke-text-rgb) / .7);max-width:520px;margin:10px 0 0;animation:keUp .9s var(--ease-out) .26s both}
.ke-hero-ctas{display:flex;gap:12px;margin-top:30px;flex-wrap:wrap;animation:keUp .9s var(--ease-out) .4s both}
.ke-hero-btn{height:54px;display:inline-flex;align-items:center;gap:8px;padding:0 24px;border-radius:999px;background:var(--color-primary);color:var(--color-primary-contrast);font-family:var(--font-display);font-weight:600;font-size:15px;box-shadow:var(--shadow-green);text-decoration:none}
.ke-hero-btn.ghost{background:none;color:var(--ke-ink-strong);border:1.5px solid rgb(var(--ke-fg-rgb) / .28);box-shadow:none}
.ke-hero-btn:focus-visible,.ke-hero-help:focus-visible{outline:2px solid var(--ke-green-400);outline-offset:3px}
.ke-hero-help{display:inline-flex;align-items:center;gap:7px;margin-top:18px;color:var(--ke-accent-text);font-weight:600;font-size:14.5px;text-decoration:none;min-height:44px}
.ke-hero-show{position:relative;margin:0;aspect-ratio:5/4;border-radius:28px;overflow:hidden;border:1px solid rgb(var(--ke-fg-rgb) / .1);background:#0f1d18;box-shadow:0 40px 90px -30px rgba(0,0,0,.7)}
.ke-hero-slide{position:absolute;inset:0;opacity:0;animation:keHeroFade ${n * 4}s infinite}
.ke-hero-slide:first-child{opacity:1}
.ke-hero-slide figcaption{position:absolute;left:0;right:0;bottom:0;padding:48px 22px 18px;background:linear-gradient(180deg,transparent,rgba(5,12,9,.88));display:grid;gap:2px}
.ke-hero-slide figcaption strong{font-family:var(--font-display);font-size:19px;color:var(--ke-ink-strong)}
.ke-hero-slide figcaption span{font-size:13.5px;color:rgb(var(--ke-text-rgb) / .78)}
.ke-hero-dash{position:absolute;inset:22px 22px 90px;display:grid;grid-template-columns:1fr 1fr;gap:12px}
.ke-hero-dash div{display:grid;align-content:space-between;padding:16px;border-radius:18px;background:rgb(var(--ke-fg-rgb) / .05);border:1px solid rgb(var(--ke-fg-rgb) / .1)}
.ke-hero-dash small{font-family:var(--font-mono);font-size:10.5px;letter-spacing:.16em;text-transform:uppercase;color:var(--ke-accent-text)}
.ke-hero-dash b{font-family:var(--font-display);font-size:34px;color:rgb(var(--ke-fg-rgb) / max(.5, var(--ke-text-min-a)))}
@keyframes keHeroFade{0%{opacity:0}${(100 / n / 6).toFixed(2)}%{opacity:1}${(100 / n).toFixed(2)}%{opacity:1}${((100 / n) * 1.17).toFixed(2)}%{opacity:0}100%{opacity:0}}
@media (prefers-reduced-motion: reduce){.ke-hero-slide{animation:none}.ke-hero-slide:not(:first-child){display:none}}
@media (max-width:900px){
  .ke-hero-inner{grid-template-columns:1fr;gap:30px;padding:96px 20px 40px;min-height:0}
  .ke-hero-show{aspect-ratio:16/11;border-radius:22px}
}
`
