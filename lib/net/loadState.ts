/**
 * Integration states (audit §24.3, P1.8). Every place that loads data from
 * our API or an outside service shows one of these, never a silent blank and
 * never "none" when the truth is "couldn't load":
 *
 *  - loading:  still fetching
 *  - ready:    loaded (may also be `stale` or `partial`, said separately)
 *  - empty:    loaded fine, and there is genuinely nothing
 *  - failed:   the request failed — what kind of failure is said in words
 *  - offline:  the browser has no connection, so nothing was asked
 *
 * Pure and client-safe, so it is unit tested.
 */

export type LoadStatus = 'loading' | 'ready' | 'empty' | 'failed' | 'offline'

export type FailureKind = 'offline' | 'timeout' | 'not_configured' | 'unavailable' | 'rate_limited' | 'signed_out' | 'not_found' | 'server' | 'bad_request'

export class LoadError extends Error {
  kind: FailureKind
  status: number | null
  /** True only when `message` is our server's own customer-facing text. */
  fromServer: boolean
  constructor(kind: FailureKind, message: string, status: number | null = null, fromServer = false) {
    super(message)
    this.name = 'LoadError'
    this.kind = kind
    this.status = status
    this.fromServer = fromServer
  }
}

/** Which failure an HTTP status means. 503 is what our routes return when an outside service isn't set up or is down. */
export function failureFromStatus(status: number): FailureKind {
  if (status === 401 || status === 403) return 'signed_out'
  if (status === 404) return 'not_found'
  if (status === 408 || status === 504) return 'timeout'
  if (status === 429) return 'rate_limited'
  if (status === 501) return 'not_configured'
  if (status === 502 || status === 503) return 'unavailable'
  if (status >= 400 && status < 500) return 'bad_request'
  return 'server'
}

/** What went wrong for anything thrown by fetch, a timeout or a LoadError. */
export function classifyFailure(e: unknown, online = true): FailureKind {
  if (!online) return 'offline'
  if (e instanceof LoadError) return e.kind
  const name = (e as { name?: string } | null)?.name
  if (name === 'TimeoutError' || name === 'AbortError') return 'timeout'
  // fetch() rejects with a TypeError when the network itself fails.
  if (e instanceof TypeError) return 'unavailable'
  return 'server'
}

/**
 * One plain sentence for a failure. `what` names the thing, e.g. "today's JPS tariff".
 * A server's own message (already written for customers) wins where it is given.
 */
export function failureText(kind: FailureKind, what: string, serverMessage?: string | null): string {
  if (serverMessage && kind !== 'offline') return serverMessage
  switch (kind) {
    case 'offline':
      return `You’re offline, so we couldn’t load ${what}. It will load when you’re connected again.`
    case 'timeout':
      return `Loading ${what} took too long. The connection may be slow — try again.`
    case 'not_configured':
      return `${cap(what)} isn’t switched on yet.`
    case 'unavailable':
      return `We couldn’t reach the service for ${what} just now. Try again in a minute.`
    case 'rate_limited':
      return `Too many requests for ${what} in a short time. Wait a minute, then try again.`
    case 'signed_out':
      return `Sign in again to see ${what}.`
    case 'not_found':
      return `We couldn’t find ${what}.`
    case 'bad_request':
      return `We couldn’t load ${what} with those details.`
    case 'server':
      return `Something went wrong on our side loading ${what}. Try again.`
  }
}

/** Whether "try again" can help. */
export function canRetry(kind: FailureKind): boolean {
  return kind !== 'not_configured' && kind !== 'not_found' && kind !== 'bad_request' && kind !== 'signed_out'
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/**
 * GET JSON with a timeout. Throws LoadError with the right kind, carrying the
 * server's `error` message when it sent one.
 */
export async function fetchJson<T = unknown>(url: string, init: RequestInit & { timeoutMs?: number } = {}): Promise<T> {
  const { timeoutMs = 15_000, signal, ...rest } = init
  if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new LoadError('offline', 'offline')
  const timeout = typeof AbortSignal !== 'undefined' && 'timeout' in AbortSignal ? AbortSignal.timeout(timeoutMs) : undefined
  const sig = signal && timeout && 'any' in AbortSignal ? AbortSignal.any([signal, timeout]) : (signal ?? timeout)
  let res: Response
  try {
    res = await fetch(url, { ...rest, signal: sig })
  } catch (e) {
    if (signal?.aborted) throw e
    const online = typeof navigator === 'undefined' || navigator.onLine !== false
    throw new LoadError(classifyFailure(e, online), String((e as Error)?.message ?? e))
  }
  const body = (await res.json().catch(() => null)) as (T & { error?: string }) | null
  if (!res.ok) {
    const msg = typeof body?.error === 'string' && body.error.trim() ? body.error : null
    throw new LoadError(failureFromStatus(res.status), msg ?? `HTTP ${res.status}`, res.status, msg != null)
  }
  if (body == null) throw new LoadError('server', 'Empty response', res.status)
  return body
}

/** The server message to show for a LoadError, when it is one meant for people (not "HTTP 500"). */
export function serverMessage(e: unknown): string | null {
  if (!(e instanceof LoadError) || !e.fromServer || e.kind === 'offline') return null
  return e.message
}

/** Days since an ISO date (YYYY-MM-DD or timestamp); null when unreadable. */
export function ageInDays(iso: string | null | undefined, now: Date = new Date()): number | null {
  if (!iso) return null
  const t = Date.parse(iso.length === 10 ? `${iso}T12:00:00Z` : iso)
  if (!Number.isFinite(t)) return null
  return Math.max(0, Math.floor((now.getTime() - t) / 86_400_000))
}

/**
 * A sentence for any caught error: a dropped connection or timeout is said in
 * words ("You're offline…") instead of the browser's "Failed to fetch"; our
 * own messages pass through.
 */
export function errorText(e: unknown, what: string): string {
  const online = typeof navigator === 'undefined' || navigator.onLine !== false
  const kind = classifyFailure(e, online)
  if (e instanceof LoadError) return failureText(kind, what, serverMessage(e))
  if (kind === 'offline' || kind === 'timeout' || e instanceof TypeError) return failureText(kind, what)
  if (e instanceof SyntaxError) return failureText('server', what)
  const m = (e as Error | null)?.message
  return m && !/^(Failed to fetch|NetworkError|Load failed|network error)/i.test(m) ? m : failureText('unavailable', what)
}
