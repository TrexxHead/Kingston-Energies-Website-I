'use client'

import { useState, type InputHTMLAttributes } from 'react'
import { Eye, EyeOff } from 'lucide-react'

/** A password box with a button to show or hide what's been typed. Starts hidden. */
export default function PasswordInput({ style, ...rest }: Omit<InputHTMLAttributes<HTMLInputElement>, 'type'>) {
  const [show, setShow] = useState(false)
  const Icon = show ? EyeOff : Eye
  return (
    <span style={{ position: 'relative', display: 'block' }}>
      <input {...rest} type={show ? 'text' : 'password'} autoCapitalize="none" autoCorrect="off" spellCheck={false} style={{ ...style, paddingRight: 48 }} />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        aria-label={show ? 'Hide password' : 'Show password'}
        style={{ position: 'absolute', right: 2, top: 0, bottom: 0, width: 44, display: 'grid', placeItems: 'center', border: 0, padding: 0, borderRadius: 10, background: 'transparent', color: 'inherit', opacity: 0.8, cursor: 'pointer' }}
      >
        <Icon size={19} aria-hidden />
      </button>
    </span>
  )
}
