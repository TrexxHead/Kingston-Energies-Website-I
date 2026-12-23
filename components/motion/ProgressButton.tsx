'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Check } from 'lucide-react'

/**
 * A button that becomes its own progress bar and then a button again, in the
 * same spot. `progress` is real: null = idle, 0–1 = sent so far. At 1 it shows
 * `workingText` until the caller sets it back to null.
 */
export default function ProgressButton({ children, progress, done, doneText = 'Done', workingText = 'Finishing…', busyLabel, onClick, disabled, testId }: {
  children: ReactNode
  progress: number | null
  /** True once the last run succeeded; shows a tick for a moment. */
  done?: boolean
  doneText?: string
  workingText?: string
  busyLabel: string
  onClick: () => void
  disabled?: boolean
  testId?: string
}) {
  const busy = progress != null
  const pct = Math.round((progress ?? 0) * 100)
  const was = useRef(false)
  const [tick, setTick] = useState(false)
  useEffect(() => {
    if (was.current && !busy && done) {
      setTick(true)
      const t = setTimeout(() => setTick(false), 1800)
      was.current = false
      return () => clearTimeout(t)
    }
    was.current = busy
  }, [busy, done])

  return (
    <button type="button" className="ke-prog" data-busy={busy || undefined} data-working={(busy && pct >= 100) || undefined} data-tick={tick || undefined} disabled={disabled && !busy} aria-disabled={busy || undefined} onClick={() => !busy && onClick()} data-testid={testId}>
      <span className="ke-prog-face">{tick ? <><Check size={15} aria-hidden /> {doneText}</> : children}</span>
      {busy && (
        <>
          <span className="ke-prog-bar" role="progressbar" aria-label={busyLabel} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
            <i style={{ transform: `scaleX(${progress})` }} />
          </span>
          <span className="ke-prog-pct" aria-hidden>{pct >= 100 ? workingText : `${pct}%`}</span>
        </>
      )}
    </button>
  )
}
