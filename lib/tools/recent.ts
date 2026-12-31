import { ALL_TOOL_HREFS } from '@/components/nav/energyNav'

/** The tools someone used last, kept in this browser only. Newest first. */
export const RECENT_KEY = 'ke-recent-tools-v1'
const MAX = 4

export function rememberTool(list: string[], path: string): string[] {
  const href = ALL_TOOL_HREFS.find((h) => h === path)
  return href ? [href, ...list.filter((x) => x !== href)].slice(0, MAX) : list
}

export function readRecent(raw: string | null): string[] {
  try {
    const v = JSON.parse(raw ?? '[]')
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string' && ALL_TOOL_HREFS.includes(x)).slice(0, MAX) : []
  } catch {
    return []
  }
}

/** Something started and left half done, read from what each tool already saves in this browser. */
export function unfinished(get: (key: string) => string | null): { href: string; text: string }[] {
  const read = (k: string): Record<string, unknown> | null => {
    try {
      const v = JSON.parse(get(k) ?? 'null')
      return v && typeof v === 'object' ? v : null
    } catch {
      return null
    }
  }
  const out: { href: string; text: string }[] = []
  const storm = read('ke-storm-ready-backup-v1')
  const chosen = Array.isArray(storm?.rows) ? (storm!.rows as { w?: string }[]).filter((r) => r.w).length : 0
  if (chosen > 0 && !storm?.cap) out.push({ href: '/storm-ready#backup-runtime', text: `You picked ${chosen} ${chosen === 1 ? 'thing' : 'things'} to keep on. Add your battery’s size.` })
  const fin = read('ke-financing-v2')
  if (fin?.price && !fin.rate) out.push({ href: '/financing', text: 'Your loan has a price but no interest rate yet.' })
  return out
}
