const MESSAGES: Record<string, string> = {
  ACCOUNT_DELETED: 'This account has been deleted. Contact us if you’d like it reinstated.',
  SIGN_IN_UNAVAILABLE: 'Sign-in isn’t working right now, and it’s nothing you did. Please try again in a few minutes.',
  TOO_MANY: 'Too many attempts. Please wait 15 minutes and try again.',
  PASSKEY_UNKNOWN: 'That passkey isn’t connected to an account here. Sign in another way, then add it in Settings.',
  PASSKEY_UNSUPPORTED: 'This browser can’t use passkeys. Please sign in another way.',
}

/** What to tell the visitor for a sign-in error code. */
export const signInMessage = (code: string, fallback = 'That sign-in didn’t go through. Please try again, or use another way.') => MESSAGES[code] ?? fallback

/** Where to go after signing in: same-site paths only. */
export const safeReturn = (to: string | null | undefined) => (to && /^\/(?![/\\])/.test(to) && !/[\u0000-\u001f]/.test(to) ? to : null)
