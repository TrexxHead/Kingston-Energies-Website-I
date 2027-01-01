import { NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import type { RegistrationResponseJSON } from '@simplewebauthn/server'
import { authOptions } from '@/lib/authOptions'
import { addPasskey, passkeysReady } from '@/lib/auth/passkeys.server'
import { deviceName } from '@/lib/auth/rp'
import { sendPasskeyAdded } from '@/lib/email'
import { prisma } from '@/lib/prisma'

const no = () => NextResponse.json({ error: 'Please sign in.' }, { status: 401 })

export async function GET() {
  const session = await getServerSession(authOptions)
  if (!session?.user?.id) return no()
  if (!(await passkeysReady())) return NextResponse.json({ ready: false, passkeys: [] })
  const passkeys = await prisma.passkey.findMany({ where: { userId: session.user.id }, orderBy: { createdAt: 'asc' }, select: { id: true, name: true, createdAt: true, lastUsedAt: true } })
  return NextResponse.json({ ready: true, passkeys })
}

export async function POST(request: Request) {
  const session = await getServerSession(authOptions)
  if (!session?.user?.id) return no()
  const response = (await request.json().catch(() => null)) as RegistrationResponseJSON | null
  const name = deviceName(request.headers.get('user-agent') ?? '')
  if (!response || !(await addPasskey(session.user.id, response, name))) return NextResponse.json({ error: 'That passkey couldn’t be saved. Please try again.' }, { status: 400 })
  // Tells the owner, in case it wasn't them.
  if (session.user.email) await sendPasskeyAdded(session.user.email, name)
  return NextResponse.json({ ok: true }, { status: 201 })
}

export async function DELETE(request: Request) {
  const session = await getServerSession(authOptions)
  if (!session?.user?.id) return no()
  const id = new URL(request.url).searchParams.get('id') ?? ''
  const gone = await prisma.passkey.deleteMany({ where: { id, userId: session.user.id } })
  return gone.count ? NextResponse.json({ ok: true }) : NextResponse.json({ error: 'That passkey is already gone.' }, { status: 404 })
}
