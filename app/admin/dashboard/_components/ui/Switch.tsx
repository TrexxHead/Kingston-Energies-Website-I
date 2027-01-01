'use client'

import SquashSwitch from '@/components/motion/SquashSwitch'

interface SwitchProps {
  checked: boolean
  onChange: (checked: boolean) => void
}

/** Admin switch: the shared squash switch at console size. */
export default function Switch({ checked, onChange }: SwitchProps) {
  return <SquashSwitch checked={checked} onChange={onChange} size={24} />
}
