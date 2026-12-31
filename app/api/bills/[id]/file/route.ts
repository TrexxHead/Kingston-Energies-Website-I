import { NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { z } from 'zod'
import { authOptions } from '@/lib/authOptions'
import { prisma } from '@/lib/prisma'
import { rateLimit } from '@/lib/rateLimit'
import { logServerError } from '@/lib/clientLog'
import { buildPath, deleteAdminFile, isStorageConfigured, signedUrl, uploadAdminFile } from '@/lib/storage'

/** The photo or PDF behind a saved bill, kept privately only when the customer asks for it. */

const EXT = { 'image/jpeg': 'jpg', 'application/pdf': 'pdf' } as const
const MAGIC = { 'image/jpeg': [0xff, 0xd8, 0xff], 'application/pdf': [0x25, 0x50, 0x44, 0x46] } as const
const body = z.object({ mediaType: z.enum(['image/jpeg', 'application/pdf']), data: z.string().min(100).max(4_300_000).regex(/^[A-Za-z0-9+/=]+$/) })

async function own(id: string) {
  const session = await getServerSession(authOptions)
  if (!session?.user?.id) return null
  return prisma.energyBill.findFirst({ where: { id, userId: session.user.id } })
}

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!isStorageConfigured()) return NextResponse.json({ error: 'Keeping the file isn’t switched on yet; the figures are saved.' }, { status: 503 })
  const bill = await own((await params).id)
  if (!bill) return NextResponse.json({ error: 'That bill isn’t on your account.' }, { status: 404 })
  const rl = await rateLimit(`bill-file:${bill.userId}`, 40, 10 * 60_000)
  if (!rl.ok) return NextResponse.json({ error: 'Please wait a few minutes before saving more.' }, { status: 429 })
  const parsed = body.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'Send a photo or a PDF under 3 MB.' }, { status: 400 })
  const { mediaType, data } = parsed.data
  const bytes = Buffer.from(data, 'base64')
  if (!MAGIC[mediaType].every((b, i) => bytes[i] === b)) return NextResponse.json({ error: 'That file isn’t a photo or a PDF.' }, { status: 400 })
  try {
    const path = await uploadAdminFile(buildPath(`customer-bills/${bill.userId}`, `bill-${bill.periodEnd}.${EXT[mediaType]}`), bytes, mediaType)
    await prisma.energyBill.update({ where: { id: bill.id }, data: { filePath: path } })
    await deleteAdminFile(bill.filePath)
    return NextResponse.json({ ok: true })
  } catch (e) {
    logServerError(e, { path: '/api/bills/[id]/file' })
    return NextResponse.json({ error: 'The file couldn’t be kept; the figures are saved.' }, { status: 502 })
  }
}

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const url = await signedUrl((await own((await params).id))?.filePath, 120)
  return url ? NextResponse.redirect(url) : NextResponse.json({ error: 'No file is kept for that bill.' }, { status: 404 })
}
