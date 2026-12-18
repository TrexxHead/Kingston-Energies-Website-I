/**
 * Site colour mode (audit §23.3).
 *
 * The customer site has two designed looks: most pages are dark (the energy
 * tools, home, about…), while the shop, cart, checkout, hub and legal pages are
 * light. Two attributes on <html> carry that:
 *   data-ke-mode — the dark-design surfaces (tokens.css, --ke-dark-*, --ke-fg-rgb…)
 *   data-theme   — the semantic tokens the light commerce pages use (--color-*)
 *
 * The visitor chooses:
 *   default — each page as designed (dark tools, light shop). Nothing stored.
 *   light   — everything light
 *   dark    — everything dark
 *   system  — everything follows the device's light/dark setting
 * /admin keeps its own toggle and is never touched.
 */

export type ThemePref = 'default' | 'light' | 'dark' | 'system'
export type Mode = 'light' | 'dark'

export const THEME_KEY = 'ke-theme-v1'
export const THEME_EVENT = 'ke-theme-change'

export const THEME_OPTIONS: { value: ThemePref; label: string; hint: string }[] = [
  { value: 'default', label: 'Default', hint: 'Each page as designed' },
  { value: 'light', label: 'Light', hint: 'Light everywhere' },
  { value: 'dark', label: 'Dark', hint: 'Dark everywhere' },
  { value: 'system', label: 'Match my device', hint: 'Follows your phone or computer' },
]

export function isThemePref(v: unknown): v is ThemePref {
  return v === 'default' || v === 'light' || v === 'dark' || v === 'system'
}

export function resolveTheme(pref: ThemePref, prefersDark: boolean): { mode: Mode; semantic: Mode } {
  switch (pref) {
    case 'light':
      return { mode: 'light', semantic: 'light' }
    case 'dark':
      return { mode: 'dark', semantic: 'dark' }
    case 'system':
      return prefersDark ? { mode: 'dark', semantic: 'dark' } : { mode: 'light', semantic: 'light' }
    default:
      return { mode: 'dark', semantic: 'light' }
  }
}

/**
 * Runs during HTML parsing, before first paint (inline in app/layout.tsx), so a
 * light-mode visitor never sees a dark flash. Mirrors resolveTheme() — the test
 * in tests/theme.test.ts runs it against the same cases. Also marks html.ke-js
 * (scroll-reveal may hide sections only when scripts run, audit §23.5b).
 */
export const themeInitScript = `(function(){try{var d=document.documentElement;d.classList.add('ke-js');if(location.pathname.indexOf('/admin')===0)return;var p=null;try{p=localStorage.getItem('${THEME_KEY}')}catch(e){}var dk=!!(window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches);var m='dark',s='light';if(p==='light'){m='light';s='light'}else if(p==='dark'){m='dark';s='dark'}else if(p==='system'){m=dk?'dark':'light';s=m}d.setAttribute('data-ke-mode',m);d.setAttribute('data-theme',s)}catch(e){}})()`

export function readThemePref(): ThemePref {
  try {
    const v = localStorage.getItem(THEME_KEY)
    return isThemePref(v) ? v : 'default'
  } catch {
    return 'default'
  }
}

export function applyTheme(pref: ThemePref): void {
  if (typeof document === 'undefined') return
  if (location.pathname.startsWith('/admin')) {
    // Admin has its own toggle; don't carry the customer-site mode into it on client navigation.
    document.documentElement.removeAttribute('data-ke-mode')
    return
  }
  const dark = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-color-scheme: dark)').matches
  const r = resolveTheme(pref, dark)
  document.documentElement.setAttribute('data-ke-mode', r.mode)
  document.documentElement.setAttribute('data-theme', r.semantic)
}

export function saveThemePref(pref: ThemePref): void {
  try {
    if (pref === 'default') localStorage.removeItem(THEME_KEY)
    else localStorage.setItem(THEME_KEY, pref)
  } catch {
    /* private mode: the choice lasts for this page only */
  }
  applyTheme(pref)
  window.dispatchEvent(new CustomEvent(THEME_EVENT, { detail: pref }))
}
