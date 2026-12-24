/**
 * POST with real upload progress (fetch can't report it). `onProgress` gets 0–1
 * for bytes sent; after 1 the server may still be working on the file.
 */
export function postWithProgress<T = Record<string, unknown>>(url: string, body: XMLHttpRequestBodyInit, onProgress: (p: number) => void, headers: Record<string, string> = {}): Promise<{ ok: boolean; status: number; data: T & { error?: string } }> {
  return new Promise((resolve, reject) => {
    const x = new XMLHttpRequest()
    x.open('POST', url)
    for (const [k, v] of Object.entries(headers)) x.setRequestHeader(k, v)
    x.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total)
    x.upload.onload = () => onProgress(1)
    x.onerror = () => reject(new TypeError('Network error'))
    x.onload = () => {
      let data = {} as T & { error?: string }
      try {
        data = JSON.parse(x.responseText)
      } catch {
        /* no JSON body */
      }
      resolve({ ok: x.status >= 200 && x.status < 300, status: x.status, data })
    }
    x.send(body)
  })
}
