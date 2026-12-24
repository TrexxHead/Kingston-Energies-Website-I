/** True when the visitor has asked for less motion. Every script-driven effect in this folder checks it. */
export const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** One step of a damped spring. Returns [position, velocity]. dt in seconds. */
export function springStep(x: number, v: number, target: number, stiffness: number, damping: number, dt: number): [number, number] {
  const a = stiffness * (target - x) - damping * v
  const nv = v + a * dt
  return [x + nv * dt, nv]
}
