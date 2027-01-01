import { describe, expect, it } from 'vitest'
import { needsFullLoad, OWN_POLICY_PATHS } from '@/lib/ownPolicy'
import nextConfig from '../next.config.js'

describe('map pages load with their own security policy', () => {
  it('lists every page next.config.js gives a maps policy', async () => {
    const rules = await (nextConfig as { headers: () => Promise<{ source: string; headers: { key: string; value: string }[] }[]> }).headers()
    const wide = rules
      .filter((r) => !r.source.startsWith('/maps/') && r.headers.some((h) => h.key === 'Content-Security-Policy' && h.value.includes('googleapis.com')))
      .map((r) => r.source)
    expect(wide.sort()).toEqual([...OWN_POLICY_PATHS].sort())
  })

  it('asks for a full load only when arriving from another page', () => {
    expect(needsFullLoad('/solar', '/')).toBe(true)
    expect(needsFullLoad('/solar/', '/tools')).toBe(true)
    expect(needsFullLoad('/solar', '/energy-map')).toBe(true)
    expect(needsFullLoad('/solar', '/solar')).toBe(false)
    expect(needsFullLoad('/solar/design', '/')).toBe(false)
    expect(needsFullLoad('/shop', '/solar')).toBe(false)
  })
})
