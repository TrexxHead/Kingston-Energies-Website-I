import { isEmailConfigured } from '@/lib/email'
import { passkeysReady } from './passkeys.server'

export interface SignInWays {
  google: boolean
  microsoft: boolean
  emailCode: boolean
  passkey: boolean
}

export const googleOn = () => Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET)
// Microsoft doesn't vouch for the e-mail it gives, so the first sign-in is confirmed with an e-mailed code.
export const microsoftOn = () => Boolean(process.env.MICROSOFT_CLIENT_ID && process.env.MICROSOFT_CLIENT_SECRET) && isEmailConfigured()

/** Which ways of signing in are set up here. The pages offer only these. */
export async function signInWays(): Promise<SignInWays> {
  return { google: googleOn(), microsoft: microsoftOn(), emailCode: isEmailConfigured(), passkey: await passkeysReady() }
}
