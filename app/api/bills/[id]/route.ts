import { NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/authOptions'
import { deleteBills } from '@/lib/bills/billStore.server'

/** Remove one of the signed-in customer's saved bills, with its file. */
export async function DELETE(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getServerSession(authOptions)
  if (!session?.user?.id) return NextResponse.json({ error: 'Please sign in.' }, { status: 401 })
  const n = await deleteBills(session.user.id, (await params).id)
  return n ? NextResponse.json({ deleted: n }) : NextResponse.json({ error: 'That bill isn’t on your account.' }, { status: 404 })
}
