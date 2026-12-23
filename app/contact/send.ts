/** Posts to /api/contact. Returns null when it was saved, otherwise what to tell the visitor. */
export async function postContact(body: Record<string, unknown>): Promise<string | null> {
  const elsewhere = 'Please call 876-338-9958 instead.'
  try {
    const res = await fetch('/api/contact', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    if (res.ok) return null
    const { error } = await res.json().catch(() => ({ error: null }))
    return res.status === 400 || res.status === 429 ? `${error ?? 'Please check the form.'}` : `Your message wasn’t sent: something failed on our side. ${elsewhere}`
  } catch {
    return `Your message wasn’t sent: the connection dropped. Try again, or ${elsewhere.charAt(0).toLowerCase()}${elsewhere.slice(1)}`
  }
}
