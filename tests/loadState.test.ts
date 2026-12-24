import { describe, it, expect, vi, afterEach } from 'vitest'
import { LoadError, ageInDays, canRetry, classifyFailure, errorText, failureFromStatus, failureText, fetchJson, serverMessage } from '@/lib/net/loadState'
import { REVIEW_AFTER_DAYS, recordFreshness } from '@/lib/refdata/freshness'

describe('integration states (audit §24.3)', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('maps HTTP statuses to failures', () => {
    expect(failureFromStatus(401)).toBe('signed_out')
    expect(failureFromStatus(404)).toBe('not_found')
    expect(failureFromStatus(429)).toBe('rate_limited')
    expect(failureFromStatus(503)).toBe('unavailable')
    expect(failureFromStatus(504)).toBe('timeout')
    expect(failureFromStatus(501)).toBe('not_configured')
    expect(failureFromStatus(400)).toBe('bad_request')
    expect(failureFromStatus(500)).toBe('server')
  })

  it('classifies thrown errors, offline first', () => {
    expect(classifyFailure(new TypeError('Failed to fetch'))).toBe('unavailable')
    expect(classifyFailure(new TypeError('Failed to fetch'), false)).toBe('offline')
    expect(classifyFailure(Object.assign(new Error('t'), { name: 'TimeoutError' }))).toBe('timeout')
    expect(classifyFailure(new LoadError('rate_limited', 'x', 429))).toBe('rate_limited')
    expect(classifyFailure(new Error('?'))).toBe('server')
  })

  it('says each failure in words, preferring the server’s own message except offline', () => {
    expect(failureText('offline', 'today’s JPS tariff')).toMatch(/^You’re offline, so we couldn’t load today’s JPS tariff/)
    expect(failureText('not_configured', 'route planning')).toBe('Route planning isn’t switched on yet.')
    expect(failureText('unavailable', 'solar data', 'PVGIS is down.')).toBe('PVGIS is down.')
    expect(failureText('offline', 'solar data', 'PVGIS is down.')).toMatch(/offline/)
  })

  it('offers "try again" only when it can help', () => {
    expect(canRetry('offline')).toBe(true)
    expect(canRetry('timeout')).toBe(true)
    expect(canRetry('not_found')).toBe(false)
    expect(canRetry('not_configured')).toBe(false)
  })

  it('keeps customer-facing server messages and drops technical ones', () => {
    expect(serverMessage(new LoadError('unavailable', 'Solar data is unavailable right now.', 503, true))).toBe('Solar data is unavailable right now.')
    expect(serverMessage(new LoadError('unavailable', 'Failed to fetch'))).toBeNull()
    expect(serverMessage(new LoadError('server', 'HTTP 500', 500))).toBeNull()
    expect(serverMessage(new LoadError('unavailable', 'HTTP 503', 503))).toBeNull()
    expect(serverMessage(new Error('x'))).toBeNull()
  })

  it('never shows the browser’s "Failed to fetch"', () => {
    expect(errorText(new TypeError('Failed to fetch'), 'the bill reader')).toMatch(/couldn’t reach the service for the bill reader/)
    expect(errorText(new SyntaxError('Unexpected token <'), 'the route')).toMatch(/Something went wrong on our side loading the route/)
    expect(errorText(new Error('That file is too large — under 3 MB, please.'), 'x')).toBe('That file is too large — under 3 MB, please.')
    expect(errorText(new LoadError('rate_limited', 'Too many requests — try again shortly.', 429, true), 'x')).toBe('Too many requests — try again shortly.')
  })

  it('fetchJson: ok, server error with message, network failure, offline', async () => {
    const ok = vi.fn(async () => new Response(JSON.stringify({ record: null }), { status: 200 }))
    vi.stubGlobal('fetch', ok)
    await expect(fetchJson('/x')).resolves.toEqual({ record: null })

    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ error: 'PVGIS is down.' }), { status: 503 })))
    await expect(fetchJson('/x')).rejects.toMatchObject({ kind: 'unavailable', status: 503, message: 'PVGIS is down.', fromServer: true })

    vi.stubGlobal('fetch', vi.fn(async () => new Response('<html>', { status: 500 })))
    await expect(fetchJson('/x')).rejects.toMatchObject({ kind: 'server', message: 'HTTP 500' })

    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch') }))
    await expect(fetchJson('/x')).rejects.toMatchObject({ kind: 'unavailable', fromServer: false })

    vi.stubGlobal('navigator', { onLine: false })
    const never = vi.fn()
    vi.stubGlobal('fetch', never)
    await expect(fetchJson('/x')).rejects.toMatchObject({ kind: 'offline' })
    expect(never).not.toHaveBeenCalled()
  })

  it('ages dates in whole days', () => {
    const now = new Date('2026-12-19T15:00:00Z')
    expect(ageInDays('2026-12-19', now)).toBe(0)
    expect(ageInDays('2026-12-01', now)).toBe(18)
    expect(ageInDays('not a date', now)).toBeNull()
    expect(ageInDays(null, now)).toBeNull()
  })

  it('flags a published record as possibly out of date after its review window', () => {
    const now = new Date('2026-12-19T15:00:00Z')
    expect(REVIEW_AFTER_DAYS.fuel_price).toBe(14)
    expect(recordFreshness('fuel_price', '2026-12-10', now).stale).toBe(false)
    expect(recordFreshness('fuel_price', '2026-11-20', now)).toEqual({ stale: true, ageDays: 29, checkedOn: '2026-11-20' })
    expect(recordFreshness('tariff', '2026-03-01', now).stale).toBe(false)
    expect(recordFreshness('install_price', null, now)).toEqual({ stale: false, ageDays: null, checkedOn: null })
  })
})
