import Link from 'next/link'

const LINKS = [
  { href: '/shop', label: 'Shop' },
  { href: '/my-energy', label: 'My Energy' },
  { href: '/tools', label: 'Energy tools' },
  { href: '/energy', label: 'Solar & backup' },
  { href: '/guides', label: 'Learn' },
  { href: '/track', label: 'Track an order' },
  { href: '/contact', label: 'Contact' },
]

/** On phones and tablets, the main menu as a sideways-scrolling row at the top of the shop. */
export default function ShopStrip({ current }: { current: string }) {
  return (
    <nav className="ke-strip" aria-label="Site sections">
      <ul>
        {LINKS.map((l) => (
          <li key={l.href}>
            <Link href={l.href} aria-current={current === l.href ? 'page' : current.startsWith('/product') && l.href === '/shop' ? 'true' : undefined}>{l.label}</Link>
          </li>
        ))}
      </ul>
      <style>{CSS}</style>
    </nav>
  )
}

const CSS = `
.ke-strip{display:none}
@media (max-width:1179px){
  .ke-strip{display:block;border-bottom:1px solid var(--color-border);-webkit-mask:linear-gradient(90deg,#000 calc(100% - 44px),transparent);mask:linear-gradient(90deg,#000 calc(100% - 44px),transparent)}
  .ke-strip ul{display:flex;gap:22px;list-style:none;margin:0;padding:0 44px 0 20px;overflow-x:auto;scrollbar-width:none}
  .ke-strip ul::-webkit-scrollbar{display:none}
  .ke-root .ke-strip a{display:flex;align-items:center;min-height:46px;white-space:nowrap;font-size:14.5px;font-weight:600;color:var(--color-text-secondary);text-decoration:none}
  .ke-root .ke-strip a[aria-current]{position:relative;color:var(--color-text)}
  .ke-strip a[aria-current]::after{content:'';position:absolute;inset:auto -6px 0;height:2.5px;border-radius:2px;background:var(--color-primary)}
}
`
