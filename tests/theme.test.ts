import { describe, expect, it } from 'vitest'
import { resolveTheme, themeInitScript, THEME_KEY, isThemePref, type ThemePref } from '@/lib/theme'

/** Runs the inline pre-paint script against a stub <html>, localStorage and matchMedia. */
function runInit(stored: string | null, prefersDark: boolean, path = '/') {
  const attrs: Record<string, string> = {}
  const classes: string[] = []
  const documentElement = { setAttribute: (k: string, v: string) => (attrs[k] = v), classList: { add: (c: string) => classes.push(c) } }
  const window = { matchMedia: () => ({ matches: prefersDark }) }
  const localStorage = { getItem: (k: string) => (k === THEME_KEY ? stored : null) }
  new Function('document', 'window', 'localStorage', 'location', themeInitScript)({ documentElement }, window, localStorage, { pathname: path })
  return { attrs, classes }
}

describe('colour mode (audit §23.3)', () => {
  const prefs: ThemePref[] = ['light', 'dark', 'system']

  it('with nothing stored, every page follows the device', () => {
    expect(runInit(null, true).attrs).toEqual({ 'data-ke-mode': 'dark', 'data-theme': 'dark' })
    expect(runInit(null, false).attrs).toEqual({ 'data-ke-mode': 'light', 'data-theme': 'light' })
  })

  it('light and dark apply everywhere; system follows the device', () => {
    expect(resolveTheme('light', true)).toEqual({ mode: 'light', semantic: 'light' })
    expect(resolveTheme('dark', false)).toEqual({ mode: 'dark', semantic: 'dark' })
    expect(resolveTheme('system', true)).toEqual({ mode: 'dark', semantic: 'dark' })
    expect(resolveTheme('system', false)).toEqual({ mode: 'light', semantic: 'light' })
  })

  it('the pre-paint script matches resolveTheme for every choice', () => {
    for (const p of prefs)
      for (const dark of [true, false]) {
        const { attrs, classes } = runInit(p, dark)
        const r = resolveTheme(p, dark)
        expect(attrs['data-ke-mode']).toBe(r.mode)
        expect(attrs['data-theme']).toBe(r.semantic)
        expect(classes).toContain('ke-js')
      }
  })

  it('ignores junk in storage and never touches /admin', () => {
    // 'default' was a choice until 23 Dec 2026.
    for (const old of ['purple', 'default']) expect(runInit(old, false).attrs).toEqual({ 'data-ke-mode': 'light', 'data-theme': 'light' })
    expect(runInit('light', false, '/admin/dashboard').attrs).toEqual({})
    expect(isThemePref('purple')).toBe(false)
  })
})
