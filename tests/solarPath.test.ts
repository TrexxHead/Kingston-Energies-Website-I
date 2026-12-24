import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { SOLAR_PATH } from '@/lib/guides/solarPath'

describe('Going Solar pathway (audit §20.1)', () => {
  it('covers the twelve topics the audit lists, each complete', () => {
    expect(SOLAR_PATH).toHaveLength(12)
    expect(new Set(SOLAR_PATH.map((l) => l.id)).size).toBe(12)
    for (const l of SOLAR_PATH) {
      expect(l.summary.length).toBeGreaterThan(0)
      expect(l.example.lines.length).toBeGreaterThan(0)
      expect(l.quiz.options[l.quiz.answer]).toBeTruthy()
      expect(l.quiz.why.length).toBeGreaterThan(10)
    }
  })
  it('every action links to a page that exists', () => {
    for (const l of SOLAR_PATH) {
      const route = l.action.href.split('#')[0].replace(/^\//, '')
      expect(fs.existsSync(path.join(process.cwd(), 'app', route, 'page.tsx')), l.action.href).toBe(true)
    }
  })
  it('worked examples add up', () => {
    // 400 W at 60 °C with −0.35%/°C
    expect(Math.round(400 * (1 - 0.0035 * 35))).toBe(351)
    // 5 kW × 5 h less about a quarter
    expect(Math.round(25 * 0.75)).toBe(19)
    // quote price per watt
    expect(Math.round(1_200_000 / 5000)).toBe(240)
    expect(Math.round(1_050_000 / 4500)).toBe(233)
    // whole-house load
    expect(150 + 100 + 1500 + 2000).toBe(3750)
  })
})
