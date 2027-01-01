import { describe, it, expect } from 'vitest'
import { quoteHref, readQuoteItems, MAX_QUOTE_QTY } from '@/lib/shop/quoteLink'
import { CATALOG } from '@/lib/catalog'
import { kitFor, runsOn } from '@/lib/energy/whatPowers'
import { PICTURED } from '@/lib/energy/appliancePictures'

describe('bulk order link', () => {
  const [a, b] = CATALOG
  it('carries quantities to the quote form and back', () => {
    const url = new URL(quoteHref({ [a.id]: 10, [b.id]: 0 }), 'https://x.test')
    expect(readQuoteItems(url.searchParams.get('items'))).toEqual({ [a.id]: 10 })
    expect(url.searchParams.get('for')).toBe('bulk')
  })
  it('drops unknown products and bad numbers, and caps the quantity', () => {
    expect(readQuoteItems(`nope:5,${a.id}:-2,${b.id}:9999,__proto__:3`)).toEqual({ [b.id]: MAX_QUOTE_QTY })
    expect(readQuoteItems(null)).toEqual({})
  })
})

describe('what will this power', () => {
  it('never says a USB power bank can run something that needs a wall socket', () => {
    const usb = PICTURED.filter((p) => runsOn(p.key, 'bank')).map((p) => p.key).sort()
    expect(usb).toEqual(['charging', 'computer'])
  })
  it('has a written answer for every picture, and a home battery runs them all', () => {
    for (const p of PICTURED) {
      expect(kitFor(p.key).why, p.key).not.toBe('Check its label first.')
      expect(runsOn(p.key, 'home')).toBe(true)
    }
  })
})
