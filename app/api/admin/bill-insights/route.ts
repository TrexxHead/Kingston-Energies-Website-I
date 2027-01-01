import { NextResponse } from 'next/server'
import { guardAdmin } from '@/lib/requireAdmin'
import { billPatterns, readStats } from '@/lib/bills/learning.server'
import { MIN_HOUSEHOLDS, readAccuracy, readingHint } from '@/lib/bills/learning'

/** What customers' bills have taught the system. Group figures only — no customer can be looked up here. */
export async function GET() {
  const denied = await guardAdmin()
  if (denied) return denied
  const [patterns, stats] = await Promise.all([billPatterns(), readStats()])
  return NextResponse.json({ patterns, accuracy: readAccuracy(stats), hint: readingHint(stats).trim(), minHomes: MIN_HOUSEHOLDS }, { headers: { 'Cache-Control': 'no-store' } })
}
