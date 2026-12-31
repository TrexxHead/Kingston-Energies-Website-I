import type { EnergyBill } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { deleteAdminFile } from '@/lib/storage'
import { forgetBills } from './learning.server'
import type { BillFigures, SavedBill } from './savedBill'

/** Bills a customer chose to keep. Every query is scoped to the owner. */

const figures = (b: EnergyBill): BillFigures => ({
  periodStart: b.periodStart,
  periodEnd: b.periodEnd,
  kwh: b.kwh,
  readingType: b.readingType as BillFigures['readingType'],
  currentCharges: b.currentCharges,
  fixedCharges: b.fixedCharges,
  arrears: b.arrears,
  credits: b.credits,
  fuelRatePerKwh: b.fuelRatePerKwh,
  source: b.source === 'app' ? 'app' : 'bill',
})

export async function listBills(userId: string): Promise<SavedBill[]> {
  const rows = await prisma.energyBill.findMany({ where: { userId }, orderBy: { periodEnd: 'asc' }, take: 240 })
  return rows.map((b) => ({ id: b.id, hasFile: !!b.filePath, ...figures(b) }))
}

export async function saveBills(userId: string, bills: BillFigures[]): Promise<SavedBill[]> {
  await prisma.$transaction(
    bills.map((b) => {
      const data = { ...b, fixedCharges: b.fixedCharges ?? null, arrears: b.arrears ?? null, credits: b.credits ?? null, fuelRatePerKwh: b.fuelRatePerKwh ?? null, source: b.source ?? 'bill' }
      return prisma.energyBill.upsert({ where: { userId_periodStart_periodEnd: { userId, periodStart: b.periodStart, periodEnd: b.periodEnd } }, create: { userId, ...data }, update: data })
    }),
  )
  return listBills(userId)
}

/** Delete one bill (or all): the figures, the stored file and what the system learned from it. */
export async function deleteBills(userId: string, id?: string): Promise<number> {
  const rows = await prisma.energyBill.findMany({ where: { userId, ...(id ? { id } : {}) } })
  if (!rows.length) return 0
  await Promise.all(rows.map((r) => deleteAdminFile(r.filePath)))
  await forgetBills(rows.map(figures))
  return (await prisma.energyBill.deleteMany({ where: { userId, id: { in: rows.map((r) => r.id) } } })).count
}
