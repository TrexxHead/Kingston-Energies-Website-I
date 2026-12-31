'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { ArrowRight, History } from 'lucide-react'
import { LEARN_GROUPS, SOLUTION_GROUPS, TOOL_GROUPS } from '@/components/nav/energyNav'
import { RECENT_KEY, readRecent, unfinished } from '@/lib/tools/recent'

const LINKS = [...TOOL_GROUPS, ...SOLUTION_GROUPS, ...LEARN_GROUPS].flatMap((g) => g.links)

/** What this visitor left half done, then the tools they used last. Nothing shows on a first visit. */
export default function PickUp() {
  const [recent, setRecent] = useState<string[]>([])
  const [todo, setTodo] = useState<{ href: string; text: string }[]>([])
  useEffect(() => {
    try {
      setRecent(readRecent(localStorage.getItem(RECENT_KEY)))
      setTodo(unfinished((k) => localStorage.getItem(k)))
    } catch {
      /* storage off */
    }
  }, [])
  if (!recent.length && !todo.length) return null
  return (
    <section className="ke-tl-block" aria-labelledby="tl-back" data-testid="tools-pickup">
      <h2 id="tl-back">Pick up where you left off</h2>
      <ul className="ke-tl-needs">
        {todo.map((t) => (
          <li key={t.href}>
            <Link href={t.href} className="is-todo"><History size={20} aria-hidden /><span>{t.text}</span><ArrowRight size={15} aria-hidden /></Link>
          </li>
        ))}
        {recent.map((href) => {
          const l = LINKS.find((x) => x.href === href)
          return l ? (
            <li key={href}>
              <Link href={href}><l.Icon size={20} aria-hidden /><span>{l.label}</span><ArrowRight size={15} aria-hidden /></Link>
            </li>
          ) : null
        })}
      </ul>
    </section>
  )
}
