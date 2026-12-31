import { createHmac, randomUUID } from 'crypto'
import { prisma } from '@/lib/prisma'
import type { BillFigures, ReadOutcome } from './savedBill'
import { observationFrom, readingHint, summarisePatterns, type BillPatterns, type ReadStat } from './learning'

/**
 * Where bill lessons are kept. Every call here degrades to "nothing learned"
 * if the tables haven't been added yet — learning must never break a
 * customer's own breakdown.
 */

const TTL = 10 * 60_000
let patternCache: { at: number; value: BillPatterns } | null = null
let hintCache: { at: number; value: string } | null = null

const EMPTY = summarisePatterns([])

/** Keyed hash of the figures: spots the same bill twice, and lets it be withdrawn. Not reversible without the server's key. */
export function fingerprint(b: Pick<BillFigures, 'periodStart' | 'periodEnd' | 'kwh' | 'currentCharges'>): string {
  const key = process.env.NEXTAUTH_SECRET
  if (!key) throw new Error('NEXTAUTH_SECRET is not set')
  return createHmac('sha256', key).update(`bill|${b.periodStart}|${b.periodEnd}|${b.kwh}|${b.currentCharges}`).digest('base64url')
}

export async function learnFromBills(bills: BillFigures[], ctx: { parish?: string | null; people?: string | null }, outcomes: ReadOutcome[]): Promise<number> {
  const household = randomUUID()
  const rows = bills.flatMap((b) => {
    const o = observationFrom(b, { household, ...ctx })
    return o ? [{ ...o, fingerprint: fingerprint(b) }] : []
  })
  const saved = rows.length ? (await prisma.billObservation.createMany({ data: rows, skipDuplicates: true })).count : 0
  const tally = new Map<string, ReadOutcome & { count: number }>()
  for (const o of outcomes) {
    const id = `${o.field}:${o.confidence}:${o.outcome}`
    const t = tally.get(id) ?? { ...o, count: 0 }
    t.count++
    tally.set(id, t)
  }
  // A bill that was already counted teaches nothing new about the reader either.
  if (saved > 0) for (const [id, t] of tally) await prisma.billReadStat.upsert({ where: { id }, create: { id, ...t }, update: { count: { increment: t.count } } })
  patternCache = hintCache = null
  return saved
}

export async function forgetBills(bills: Pick<BillFigures, 'periodStart' | 'periodEnd' | 'kwh' | 'currentCharges'>[]): Promise<void> {
  if (!bills.length) return
  await prisma.billObservation.deleteMany({ where: { fingerprint: { in: bills.map(fingerprint) } } })
  patternCache = null
}

export async function billPatterns(now = new Date()): Promise<BillPatterns> {
  if (patternCache && Date.now() - patternCache.at < TTL) return patternCache.value
  try {
    const since = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 18, 1)).toISOString().slice(0, 7)
    const rows = await prisma.billObservation.findMany({ where: { month: { gte: since } }, orderBy: { month: 'desc' }, take: 20_000 })
    patternCache = { at: Date.now(), value: summarisePatterns(rows) }
    return patternCache.value
  } catch {
    return EMPTY
  }
}

export async function readStats(): Promise<ReadStat[]> {
  try {
    return await prisma.billReadStat.findMany()
  } catch {
    return []
  }
}

export async function currentReadingHint(): Promise<string> {
  if (hintCache && Date.now() - hintCache.at < TTL) return hintCache.value
  hintCache = { at: Date.now(), value: readingHint(await readStats()) }
  return hintCache.value
}
