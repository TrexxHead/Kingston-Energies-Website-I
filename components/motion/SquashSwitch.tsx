'use client'

import { useState } from 'react'

/**
 * On/off switch whose knob stretches as it slides and snaps back to round when
 * it lands: the leading edge moves first, the trailing edge catches up
 * (motion.css). Label it with `label`, or `labelledBy` when text sits beside it.
 */
export default function SquashSwitch({ checked, onChange, label, labelledBy, disabled, size = 26, testId }: {
  checked: boolean
  onChange: (next: boolean) => void
  label?: string
  labelledBy?: string
  disabled?: boolean
  /** Track height in px; the width follows. */
  size?: number
  testId?: string
}) {
  // No squash on first paint, only once someone has moved it.
  const [moved, setMoved] = useState(false)
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      aria-labelledby={labelledBy}
      disabled={disabled}
      data-moved={moved || undefined}
      data-testid={testId}
      className="ke-squash"
      style={{ ['--sq' as string]: `${size}px` }}
      onClick={() => {
        setMoved(true)
        onChange(!checked)
      }}
    >
      <span aria-hidden />
    </button>
  )
}
