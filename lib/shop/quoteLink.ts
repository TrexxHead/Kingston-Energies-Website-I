import { CATALOG } from '@/lib/catalog'

/** The contact API's limit for one line. */
export const MAX_QUOTE_QTY = 50

/** /contact/quote with the chosen quantities in the address. */
export function quoteHref(qty: Record<string, number>): string {
  const items = Object.entries(qty).filter(([, n]) => n > 0).map(([id, n]) => `${id}:${n}`).join(',')
  return `/contact/quote?for=bulk${items ? `&items=${encodeURIComponent(items)}` : ''}`
}

/** Reads those quantities back, ignoring anything that isn't a product we list. */
export function readQuoteItems(raw: string | null): Record<string, number> {
  const out: Record<string, number> = {}
  for (const part of (raw ?? '').split(',').slice(0, 20)) {
    const [id, n] = part.split(':')
    const qty = Math.floor(Number(n))
    if (qty > 0 && CATALOG.some((p) => p.id === id)) out[id] = Math.min(MAX_QUOTE_QTY, qty)
  }
  return out
}
