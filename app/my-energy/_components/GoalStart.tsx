'use client'

import Link from 'next/link'
import { Receipt, PiggyBank, CloudLightning, Sun, Building2, Car, ArrowRight } from 'lucide-react'
import { card, muted, h2, Btn } from './ui'

/**
 * Guided start (audit §8.2): pick what you want to do first, and we ask
 * only for what that first answer needs. Everything else can come later.
 */

export type MyEnergyGoal = 'bill' | 'spend' | 'outage' | 'solar' | 'business' | 'ev'

export const GOALS: { id: MyEnergyGoal; label: string; first: string; Icon: typeof Receipt }[] = [
  { id: 'bill', label: 'Understand my electricity bill', first: 'Photograph or type in your latest JPS bill.', Icon: Receipt },
  { id: 'spend', label: 'Spend less each month', first: 'Save a bill, then add your biggest appliances so we can see where it goes.', Icon: PiggyBank },
  { id: 'outage', label: 'Prepare for power outages', first: 'Pick what must keep running, then enter your battery or power station.', Icon: CloudLightning },
  { id: 'solar', label: 'Explore solar energy', first: 'Tap your roof on the map for a first estimate.', Icon: Sun },
  { id: 'business', label: 'Assess my business', first: 'See what an outage costs your business — no sign-in needed.', Icon: Building2 },
  { id: 'ev', label: 'Manage my electric vehicle', first: 'Add your car once; the cost, charging and trip tools use it.', Icon: Car },
]

export const GOAL_KEY = 'ke-my-energy-goal'

export function isGoal(v: unknown): v is MyEnergyGoal {
  return typeof v === 'string' && GOALS.some((g) => g.id === v)
}

/** Where each goal's first step lives. Goals that start inside My Energy return null. */
export const GOAL_LINK: Record<MyEnergyGoal, string | null> = {
  bill: '/bill-explainer',
  spend: null,
  outage: null,
  solar: '/solar',
  business: '/business-power-continuity#outage-calculator',
  ev: '/garage',
}

export default function GoalStart({ onPick, compact = false }: { onPick: (g: MyEnergyGoal) => void; compact?: boolean }) {
  return (
    <section style={{ ...card, display: 'grid', gap: 12, borderColor: 'var(--ke-green-500)' }} aria-labelledby="goal-title" data-testid="goal-start">
      <h2 id="goal-title" style={h2}>{compact ? 'What would you like to do next?' : 'What would you like to do first?'}</h2>
      {!compact && <p style={{ ...muted, margin: 0 }}>Pick one. We’ll only ask for what that needs — you can add more any time. Nothing needs an account.</p>}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,240px),1fr))', gap: 10 }}>
        {GOALS.map(({ id, label, first, Icon }) => {
          const href = GOAL_LINK[id]
          const inner = (
            <>
              <span style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--ke-ink-strong)', fontWeight: 600, fontSize: 15 }}>
                <Icon size={17} aria-hidden color="var(--ke-green-400)" /> {label}
              </span>
              <span style={{ ...muted, fontSize: 13 }}>{first}</span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: 'var(--ke-accent-text)', fontSize: 13, fontWeight: 600 }}>
                Start <ArrowRight size={13} aria-hidden />
              </span>
            </>
          )
          const style: React.CSSProperties = { display: 'grid', gap: 6, textAlign: 'left', padding: '14px 16px', borderRadius: 14, border: '1px solid var(--ke-dark-hairline)', background: 'rgb(var(--ke-fg-rgb) / .03)', cursor: 'pointer', textDecoration: 'none', font: 'inherit' }
          return href ? (
            <Link key={id} href={href} style={style} onClick={() => onPick(id)} data-testid={`goal-${id}`}>{inner}</Link>
          ) : (
            <button key={id} type="button" style={style} onClick={() => onPick(id)} data-testid={`goal-${id}`}>{inner}</button>
          )
        })}
      </div>
    </section>
  )
}

/** The follow-up card for goals that start inside My Energy. */
export function GoalNext({ goal, hasDevices, onQuickAdd, onDismiss }: { goal: MyEnergyGoal; hasDevices: boolean; onQuickAdd: (keys: string[]) => void; onDismiss: () => void }) {
  if (goal !== 'outage' && goal !== 'spend') return null
  return (
    <section style={{ ...card, display: 'grid', gap: 10 }} aria-labelledby="goal-next-title" data-testid="goal-next">
      <h2 id="goal-next-title" style={{ ...h2, fontSize: 18 }}>{goal === 'outage' ? 'Prepare for outages — two steps' : 'Spend less — two steps'}</h2>
      {goal === 'outage' ? (
        <ol style={{ ...muted, margin: 0, paddingLeft: 18, display: 'grid', gap: 8 }}>
          <li>
            <strong style={{ color: 'var(--ke-ink-strong)' }}>What must keep running?</strong> {hasDevices ? 'Your list is below — tick what belongs in the outage scenario.' : 'Start with the usual essentials (typical figures, marked “Assumed” until you check the labels):'}
            {!hasDevices && (
              <div style={{ marginTop: 8 }}>
                <Btn onClick={() => onQuickAdd(['fridge', 'router', 'lights', 'fan', 'charging'])}>Add fridge, Wi-Fi, lights, a fan and phone charging</Btn>
              </div>
            )}
          </li>
          <li>
            <strong style={{ color: 'var(--ke-ink-strong)' }}>What will power it?</strong> <Link href="/storm-ready#backup-runtime" style={{ color: 'var(--ke-accent-text)' }}>Enter your battery or power station</Link> — or <Link href="/find-my-power" style={{ color: 'var(--ke-accent-text)' }}>find one that fits</Link>.
          </li>
        </ol>
      ) : (
        <ol style={{ ...muted, margin: 0, paddingLeft: 18, display: 'grid', gap: 8 }}>
          <li><strong style={{ color: 'var(--ke-ink-strong)' }}>Save a bill</strong> in the <Link href="/bill-explainer" style={{ color: 'var(--ke-accent-text)' }}>Bill Explainer</Link> — the photo reader fills it in.</li>
          <li><strong style={{ color: 'var(--ke-ink-strong)' }}>Add your biggest appliances</strong> below (air conditioner, water heater, fridge, pump). The overview then shows how much of the bill they explain.</li>
        </ol>
      )}
      <div><Btn variant="ghost" onClick={onDismiss}>Hide this</Btn></div>
    </section>
  )
}
