import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest'

const sent: unknown[][] = []
vi.mock('@next/third-parties/google', () => ({ sendGAEvent: (...a: unknown[]) => sent.push(a) }))

describe('KPI events (audit §26.3)', () => {
  let mod: typeof import('@/lib/analytics')
  beforeAll(async () => {
    vi.stubEnv('NEXT_PUBLIC_GA_MEASUREMENT_ID', 'G-TEST')
    vi.stubEnv('NEXT_PUBLIC_VERCEL_ENV', 'production')
    vi.resetModules()
    mod = await import('@/lib/analytics')
  })
  afterAll(() => vi.unstubAllEnvs())
  const flush = () => new Promise((r) => setTimeout(r, 50))

  it('maps checkout failures to coarse reasons, never server text', () => {
    const r = mod.checkoutFailureReason
    expect([r(400), r(409), r(429), r(401), r(503), r(418), r('network')]).toEqual(['rejected', 'stock', 'rate_limited', 'auth', 'server', 'http_418', 'network'])
  })

  it('counts a calculator once per page load', async () => {
    sent.length = 0
    mod.analytics.trackCalculatorComplete('ev-costs')
    mod.analytics.trackCalculatorComplete('ev-costs')
    mod.analytics.trackCalculatorComplete('home-charging')
    await flush()
    expect(sent.map((a) => a[1])).toEqual(['calculator_complete', 'calculator_complete'])
    expect((sent[0][2] as Record<string, unknown>).tool).toBe('ev-costs')
  })

  it('uses GA4 standard names for leads and sends only ids', async () => {
    sent.length = 0
    mod.analytics.trackEnquiry('booking')
    mod.analytics.trackRecommendationClick('find_my_power', 'pb10')
    mod.analytics.trackCheckoutFailure('order', 'stock')
    mod.analytics.trackFinderComplete('find_my_power', 2)
    await flush()
    expect(sent.map((a) => a[1])).toEqual(['generate_lead', 'recommendation_click', 'checkout_failure', 'finder_complete'])
    const text = JSON.stringify(sent)
    expect(text).not.toMatch(/@|J\$/)
  })

  it('sends nothing outside production', async () => {
    vi.stubEnv('NEXT_PUBLIC_VERCEL_ENV', 'preview')
    vi.resetModules()
    const preview = await import('@/lib/analytics')
    sent.length = 0
    preview.analytics.trackEnquiry('booking')
    await flush()
    expect(sent).toEqual([])
  })
})
