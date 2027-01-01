'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Home, ShoppingBag, LayoutGrid, Gauge, ShoppingCart } from 'lucide-react'
import { useCart } from '@/components/cart/CartContext'

/**
 * Phone bottom bar (audit §4): Home · Shop · Tools · My Energy · Cart.
 * Only on screens under 768px and never in admin or the signed-in hub (they
 * have their own navigation). It sets --ke-bb-h so floating things (the
 * assistant, the cookie notice, toasts) sit above it instead of on top.
 */
const ITEMS = [
  { href: '/', label: 'Home', Icon: Home, match: (p: string) => p === '/' },
  { href: '/shop', label: 'Shop', Icon: ShoppingBag, match: (p: string) => p.startsWith('/shop') || p.startsWith('/product') },
  { href: '/tools', label: 'Tools', Icon: LayoutGrid, match: (p: string) => p.startsWith('/tools') },
  { href: '/my-energy', label: 'My Energy', Icon: Gauge, match: (p: string) => p.startsWith('/my-energy') },
]

export const HIDE_BOTTOM_BAR = (p: string) => p.startsWith('/admin') || p.startsWith('/hub') || p.startsWith('/checkout') || p.startsWith('/invoice')

export default function BottomBar() {
  const pathname = usePathname() ?? '/'
  const { count } = useCart()
  if (HIDE_BOTTOM_BAR(pathname)) return null
  return (
    <nav className="ke-bb ke-no-print" aria-label="Quick navigation">
      <style>{CSS}</style>
      {ITEMS.map(({ href, label, Icon, match }) => {
        const on = match(pathname)
        return (
          <Link key={href} href={href} className={on ? 'is-on' : undefined} aria-current={on ? 'page' : undefined}>
            <Icon size={20} aria-hidden />
            <span>{label}</span>
          </Link>
        )
      })}
      <Link href="/cart" className={pathname.startsWith('/cart') ? 'is-on' : undefined} aria-label={`Cart, ${count} item${count === 1 ? '' : 's'}`}>
        <span style={{ position: 'relative', display: 'inline-flex' }}>
          <ShoppingCart size={20} aria-hidden />
          {count > 0 && <b className="ke-bb-count" aria-hidden>{count > 9 ? '9+' : count}</b>}
        </span>
        <span>Cart</span>
      </Link>
    </nav>
  )
}

const CSS = `
.ke-bb{display:none}
@media (max-width:767px){
  :root{--ke-bb-h:calc(62px + env(safe-area-inset-bottom))}
  body{padding-bottom:var(--ke-bb-h);background:var(--ke-dark-deep)!important}
  .ke-bb{position:fixed;left:0;right:0;bottom:0;z-index:70;display:grid;grid-template-columns:repeat(5,1fr);height:var(--ke-bb-h);padding-bottom:env(safe-area-inset-bottom);background:rgb(var(--ke-bg-rgb) / .96);border-top:1px solid rgb(var(--ke-fg-rgb) / .1);-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px)}
  .ke-bb a{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;min-height:48px;color:rgb(var(--ke-text-rgb) / .66);font-size:11px;font-weight:600;text-decoration:none}
  .ke-bb a.is-on{color:var(--ke-tone-lime)}
  .ke-bb a:focus-visible{outline:2px solid #a3d632;outline-offset:-4px;border-radius:10px}
  .ke-bb-count{position:absolute;top:-6px;right:-9px;min-width:17px;height:17px;padding:0 4px;border-radius:999px;background:#a3d632;color:#06210f;font-size:10.5px;line-height:17px;text-align:center}
}
@media print{.ke-bb{display:none!important}}
`
