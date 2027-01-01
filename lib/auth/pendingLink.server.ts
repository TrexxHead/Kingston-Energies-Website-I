import { cookies } from 'next/headers'
import { sign, unsign } from './signed'

const COOKIE = 'ke-link'
const TTL_MS = 15 * 60_000

/** A Microsoft identity waiting for its owner to confirm an e-mail address. */
export interface PendingLink {
  provider: string
  providerAccountId: string
  email: string
  name: string
}

export async function holdLink(link: PendingLink) {
  ;(await cookies()).set(COOKIE, sign({ ...link }, TTL_MS), { httpOnly: true, sameSite: 'lax', secure: process.env.NEXTAUTH_URL?.startsWith('https') ?? true, path: '/', maxAge: TTL_MS / 1000 })
}
export const readLink = async () => unsign<PendingLink>((await cookies()).get(COOKIE)?.value)
export const dropLink = async () => void (await cookies()).delete(COOKIE)
