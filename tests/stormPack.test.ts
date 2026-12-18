import { describe, it, expect } from 'vitest'
import { buildPack } from '@/lib/storm/pack'
import { DIRECTORY } from '@/lib/stormPrepDirectory'
import { OFFICIAL, SAFETY } from '@/lib/storm/guidance'

const base = {
  generatedAt: new Date('2026-12-18T20:00:00Z'),
  summary: null,
  checklist: { items: [{ id: 'a', text: 'Charge power banks', timingLabel: '72 hours before' }, { id: 'b', text: 'Fill water', timingLabel: '72 hours before' }], checked: ['a'] },
  family: null,
  shelters: null,
  storms: null,
  directory: DIRECTORY,
  guidance: SAFETY,
  official: OFFICIAL,
}

describe('offline preparedness pack (audit §18.3)', () => {
  it('is a self-contained page with no scripts or external loads', () => {
    const html = buildPack(base)
    expect(html.startsWith('<!doctype html>')).toBe(true)
    expect(html).not.toMatch(/<script|<link|src=/i)
    expect(html).toMatch(/saved copy/)
    expect(html).toMatch(/1 of 2 done/)
    expect(html).toMatch(/☑ Charge power banks/)
    expect(html).toMatch(/tel:119/)
  })
  it('says what is missing instead of inventing it', () => {
    const html = buildPack(base)
    expect(html).toMatch(/No backup plan saved/)
    expect(html).toMatch(/No family plan saved/)
    expect(html).toMatch(/No shelter list was saved/)
  })
  it('labels shelters and storms with when they were retrieved, and escapes text', () => {
    const html = buildPack({
      ...base,
      family: { members: 'Ann <b>& Joe</b>', meetingPoint: 'Church' },
      shelters: { savedAt: '2026-12-10T15:00:00Z', sources: [{ title: 'ODPEM list', retrievedAt: '2026-12-01' }], shelters: [{ name: 'Hall', parish: 'Kingston' }] },
      storms: { savedAt: '2026-12-18T19:00:00Z', checkedAt: '2026-12-18T18:55:00Z', attribution: 'NHC', storms: [] },
    })
    expect(html).toMatch(/Retrieved .* — <strong>not live<\/strong>/)
    expect(html).toMatch(/this is not a current warning/)
    expect(html).toMatch(/Ann &lt;b&gt;&amp; Joe&lt;\/b&gt;/)
    expect(html).not.toMatch(/<b>& Joe/)
  })
})
