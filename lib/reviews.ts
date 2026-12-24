/**
 * Reviews shown to customers must come from a signed-in customer. The demo
 * rows older seeds created have no account behind them, so they never count
 * toward a rating or appear on the site.
 */
export const REAL_REVIEW = { userId: { not: null } } as const
