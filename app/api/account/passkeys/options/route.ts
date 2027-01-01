import { NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/authOptions'
import { askToAdd, MAX_PASSKEYS, passkeysReady } from '@/lib/auth/passkeys.server'
import { prisma } from '@/lib/prisma'

export async function POST() {
  const session = await getServerSession(authOptions)
  if (!session?.user?.id) return NextResponse.json({ error: 'Please sign in.' }, { status: 401 })
  if (!(await passkeysReady())) return NextResponse.json({ error: 'Passkeys aren’t available right now.' }, { status: 503 })
  const user = await prisma.user.findUnique({ where: { id: session.user.id }, select: { id: true, email: true, name: true, deletedAt: true } })
  if (!user || user.deletedAt) return NextResponse.json({ error: 'Please sign in.' }, { status: 401 })
  const options = await askToAdd(user)
  if (!options) return NextResponse.json({ error: `You can have up to ${MAX_PASSKEYS} passkeys. Remove one first.` }, { status: 400 })
  return NextResponse.json(options)
}
