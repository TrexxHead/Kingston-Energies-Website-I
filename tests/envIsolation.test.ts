import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'fs'
import { join } from 'path'
import { CLEARED_ENV, CLEARED_PREFIXES, KEPT_ENV } from './setup/isolateEnv'

function sourceFiles(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name.startsWith('.')) continue
    const p = join(dir, name)
    if (statSync(p).isDirectory()) sourceFiles(p, out)
    else if (/\.(ts|tsx)$/.test(name)) out.push(p)
  }
  return out
}

describe('test environment isolation (vercel-build runs the suite with production settings present)', () => {
  it('clears every environment variable the app reads, except the harmless ones', () => {
    const root = join(__dirname, '..')
    const names = new Set<string>()
    for (const dir of ['lib', 'app', 'components']) {
      for (const f of sourceFiles(join(root, dir))) {
        for (const m of readFileSync(f, 'utf8').matchAll(/process\.env\.([A-Z0-9_]+)/g)) names.add(m[1])
      }
    }
    const uncovered = [...names].filter(
      (n) => !KEPT_ENV.includes(n) && !CLEARED_ENV.includes(n) && !CLEARED_PREFIXES.some((p) => n.startsWith(p)),
    )
    expect(uncovered).toEqual([])
  })

  it('has removed production settings before the tests ran', () => {
    for (const n of CLEARED_ENV) expect(process.env[n], n).toBeUndefined()
  })
})
