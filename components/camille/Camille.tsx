'use client'

import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { X, Send } from 'lucide-react'
import { JORDYN_GREETING } from '@/lib/camille'
import CamilleAvatar from './CamilleAvatar'
import { useTuck } from './useTuck'

interface ChatMessage {
  role: 'user' | 'assistant'
  content: string
}

// Turn internal paths in Camille's replies into clickable links.
const PATH_RE = /(\/(?:shop|product|cart|checkout|track|services|about|contact|login|signup|hub)(?:\/[\w-]+)*(?:\?[\w=&%-]+)?)/g

function renderWithLinks(text: string, onNavigate: () => void): ReactNode[] {
  const parts = text.split(PATH_RE)
  return parts.map((part, i) => {
    if (i % 2 === 1) {
      return (
        <Link
          key={i}
          href={part}
          onClick={onNavigate}
          style={{ color: 'var(--ke-accent-text)', textDecoration: 'underline', fontWeight: 600 }}
        >
          {part}
        </Link>
      )
    }
    return <span key={i}>{part}</span>
  })
}

export default function Camille() {
  const pathname = usePathname()
  const [open, setOpen] = useState(false)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const scrollRef = useRef<HTMLDivElement>(null)
  const { ref: launcher, tucked } = useTuck<HTMLButtonElement>()

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight
  }, [messages, open])

  // On phones, step out of the way while the visitor types into a form on the
  // page, so the launcher never covers an input or its result (audit KE-020).
  const [typing, setTyping] = useState(false)
  useEffect(() => {
    const isField = (t: EventTarget | null) => t instanceof HTMLElement && t.matches('input, textarea, select, [contenteditable=true]') && !t.closest('[data-jordyn]')
    const onIn = (e: FocusEvent) => setTyping(isField(e.target) && window.innerWidth < 768)
    const onOut = () => setTyping(false)
    document.addEventListener('focusin', onIn)
    document.addEventListener('focusout', onOut)
    return () => {
      document.removeEventListener('focusin', onIn)
      document.removeEventListener('focusout', onOut)
    }
  }, [])

  // Camille is a customer-site assistant; keep it out of the admin console and the Hub app.
  if (pathname.startsWith('/admin') || pathname.startsWith('/hub')) return null

  const send = async () => {
    const text = input.trim()
    if (!text || busy) return

    const history: ChatMessage[] = [...messages, { role: 'user', content: text }]
    setMessages([...history, { role: 'assistant', content: '' }])
    setInput('')
    setBusy(true)

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: history.slice(-12) }),
      })

      if (res.status === 429) {
        const msg = await res.text()
        setMessages((prev) => {
          const next = [...prev]
          next[next.length - 1] = { role: 'assistant', content: msg }
          return next
        })
        return
      }

      if (!res.ok || !res.body) throw new Error('bad response')

      const reader = res.body.getReader()
      const decoder = new TextDecoder()
      let acc = ''
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        acc += decoder.decode(value, { stream: true })
        setMessages((prev) => {
          const next = [...prev]
          next[next.length - 1] = { role: 'assistant', content: acc }
          return next
        })
      }
    } catch {
      setMessages((prev) => {
        const next = [...prev]
        next[next.length - 1] = {
          role: 'assistant',
          content:
            typeof navigator !== 'undefined' && navigator.onLine === false
              ? 'You’re offline, so I can’t answer right now. Your message is still here — send it again once you’re connected, or call the team on 876-338-9958.'
              : 'Sorry, I had trouble responding. You can reach the team at /contact or on 876-338-9958.',
        }
        return next
      })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="ke-root ke-no-print" data-jordyn style={{ fontFamily: 'var(--font-body)' }}>
      <style>{`html[data-menu=open] [data-testid=jordyn-launcher]{display:none!important}[data-testid=jordyn-launcher]{transition:transform .28s cubic-bezier(.2,.8,.2,1),opacity .2s}[data-testid=jordyn-launcher][data-tucked]{transform:translateX(calc(var(--ke-cb-side,22px) + var(--ke-cb-size,60px) - 30px));opacity:.85}[data-testid=jordyn-launcher][data-tucked=edge]:is(:hover,:focus-visible){transform:none;opacity:1}[data-testid=jordyn-launcher][data-tucked=away]:not(:focus-visible){transform:translateX(calc(var(--ke-cb-side,22px) + var(--ke-cb-size,60px) + 8px));visibility:hidden;transition:transform .28s cubic-bezier(.2,.8,.2,1),visibility 0s .28s}@media (prefers-reduced-motion:reduce){[data-testid=jordyn-launcher]{transition:none}}@media (max-width:767px){:root{--ke-cb-size:50px;--ke-cb-gap:14px;--ke-cb-side:14px}}`}</style>
      {/* Launcher */}
      <button
        ref={launcher}
        data-tucked={(!open && tucked) || undefined}
        hidden={typing && !open}
        data-testid="jordyn-launcher"
        type="button"
        aria-label={open ? 'Close Jordyn assistant' : 'Open Jordyn assistant'}
        onClick={() => setOpen((v) => !v)}
        style={{
          position: 'fixed',
          bottom: 'calc(var(--ke-bb-h, 0px) + var(--ke-cb-gap, 22px))',
          right: 'var(--ke-cb-side, 22px)',
          zIndex: 80,
          width: 'var(--ke-cb-size, 60px)',
          height: 'var(--ke-cb-size, 60px)',
          borderRadius: '50%',
          border: '1px solid var(--ke-dark-hairline)',
          cursor: 'pointer',
          background: open ? 'var(--gradient-deep)' : 'var(--ke-dark-card)',
          color: '#fff',
          display: typing && !open ? 'none' : 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          boxShadow: 'var(--shadow-green)',
        }}
      >
        {open ? <X size={24} /> : <CamilleAvatar size={40} float />}
      </button>

      {/* Panel */}
      {open && (
        <div
          style={{
            position: 'fixed',
            bottom: 'calc(var(--ke-bb-h, 0px) + var(--ke-cb-gap, 22px) + var(--ke-cb-size, 60px) + 10px)',
            right: 'var(--ke-cb-side, 22px)',
            zIndex: 80,
            width: 'min(380px, calc(100vw - 32px))',
            height: 'min(560px, calc(100dvh - var(--ke-bb-h, 0px) - 150px))',
            display: 'flex',
            flexDirection: 'column',
            background: 'var(--ke-dark-card)',
            border: '1px solid var(--ke-dark-hairline)',
            borderRadius: 20,
            overflow: 'hidden',
            boxShadow: 'var(--shadow-xl)',
            animation: 'keUp .25s var(--ease-out)',
          }}
        >
          {/* Header */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '16px 18px', background: 'var(--gradient-deep)' }}>
            <CamilleAvatar size={40} />
            <div>
              <div style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 15, color: 'var(--ke-ink-strong)' }}>Jordyn</div>
              <div style={{ fontSize: 11.5, color: 'rgb(var(--ke-text-rgb) / .7)' }}>Kingston Energies assistant</div>
            </div>
          </div>

          {/* Messages */}
          <div ref={scrollRef} style={{ flex: 1, overflowY: 'auto', padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
            <Bubble role="assistant">{renderWithLinks(JORDYN_GREETING, () => setOpen(false))}</Bubble>
            {messages.map((m, i) => (
              <Bubble key={i} role={m.role}>
                {m.role === 'assistant' ? (
                  m.content ? renderWithLinks(m.content, () => setOpen(false)) : <TypingDots />
                ) : (
                  m.content
                )}
              </Bubble>
            ))}
          </div>

          {/* Input */}
          <form
            onSubmit={(e) => { e.preventDefault(); send() }}
            style={{ display: 'flex', gap: 8, padding: 12, borderTop: '1px solid var(--ke-dark-hairline)' }}
          >
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask Jordyn…"
              maxLength={1500}
              style={{
                flex: 1,
                height: 42,
                padding: '0 14px',
                borderRadius: 999,
                border: '1px solid var(--ke-dark-hairline)',
                background: 'rgb(var(--ke-fg-rgb) / .05)',
                color: 'var(--ke-dark-text)',
                fontSize: 14,
              }}
            />
            <button
              type="submit"
              aria-label="Send"
              disabled={busy || !input.trim()}
              style={{
                width: 42,
                height: 42,
                borderRadius: '50%',
                border: 'none',
                cursor: busy || !input.trim() ? 'default' : 'pointer',
                background: 'var(--color-primary)',
                color: 'var(--color-primary-contrast)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                opacity: busy || !input.trim() ? 0.5 : 1,
              }}
            >
              <Send size={17} />
            </button>
          </form>
        </div>
      )}
    </div>
  )
}

function Bubble({ role, children }: { role: 'user' | 'assistant'; children: ReactNode }) {
  const isUser = role === 'user'
  return (
    <div
      style={{
        alignSelf: isUser ? 'flex-end' : 'flex-start',
        maxWidth: '85%',
        padding: '10px 14px',
        borderRadius: 14,
        fontSize: 14,
        lineHeight: 1.5,
        whiteSpace: 'pre-wrap',
        background: isUser ? 'var(--color-primary)' : 'rgb(var(--ke-fg-rgb) / .06)',
        color: isUser ? '#fff' : 'var(--ke-dark-text)',
        borderBottomRightRadius: isUser ? 4 : 14,
        borderBottomLeftRadius: isUser ? 14 : 4,
      }}
    >
      {children}
    </div>
  )
}

function TypingDots() {
  return (
    <span style={{ display: 'inline-flex', gap: 4, alignItems: 'center', height: 14 }}>
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          style={{
            width: 6,
            height: 6,
            borderRadius: '50%',
            background: 'var(--ke-dark-text-muted)',
            animation: `kePulse 1s ${i * 0.15}s var(--ease-standard) infinite`,
          }}
        />
      ))}
    </span>
  )
}
