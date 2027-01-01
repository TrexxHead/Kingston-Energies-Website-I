import { NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { z } from 'zod'
import { authOptions } from '@/lib/authOptions'
import { rateLimit } from '@/lib/rateLimit'
import { logServerError } from '@/lib/clientLog'
import { isStorageConfigured } from '@/lib/storage'
import { billFigures, MAX_BILLS } from '@/lib/bills/savedBill'
import { deleteBills, listBills, saveBills } from '@/lib/bills/billStore.server'

/** The signed-in customer's own bills: GET lists them, POST keeps more, DELETE removes them all. */

const noStore = { headers: { 'Cache-Control': 'no-store' } }
const signIn = () => NextResponse.json({ error: 'Please sign in to keep bills on your account.' }, { status: 401 })
const unavailable = (e: unknown) => {
  logServerError(e, { path: '/api/bills' })
  return NextResponse.json({ error: 'Saved bills aren’t available right now. Your breakdown still works.' }, { status: 503 })
}

export async function GET() {
  const session = await getServerSession(authOptions)
  if (!session?.user?.id) return signIn()
  try {
    return NextResponse.json({ bills: await listBills(session.user.id), canKeepFiles: isStorageConfigured() }, noStore)
  } catch (e) {
    return unavailable(e)
  }
}

export async function POST(request: Request) {
  const session = await getServerSession(authOptions)
  if (!session?.user?.id) return signIn()
  const rl = await rateLimit(`bills-save:${session.user.id}`, 30, 10 * 60_000)
  if (!rl.ok) return NextResponse.json({ error: 'Please wait a few minutes before saving more.' }, { status: 429 })
  const parsed = z.object({ bills: z.array(billFigures).min(1).max(MAX_BILLS) }).safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Those bills couldn’t be read.' }, { status: 400 })
  try {
    return NextResponse.json({ bills: await saveBills(session.user.id, parsed.data.bills), canKeepFiles: isStorageConfigured() }, noStore)
  } catch (e) {
    return unavailable(e)
  }
}

export async function DELETE() {
  const session = await getServerSession(authOptions)
  if (!session?.user?.id) return signIn()
  try {
    return NextResponse.json({ deleted: await deleteBills(session.user.id) })
  } catch (e) {
    return unavailable(e)
  }
}
