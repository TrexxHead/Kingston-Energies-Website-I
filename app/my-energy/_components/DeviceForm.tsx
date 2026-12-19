'use client'

import { useState, type FormEvent } from 'react'
import { DEVICE_CATEGORIES, deviceSchema, newClientId, type DeviceMeta, type ProfileDevice } from '@/lib/energy/profileSchema'
import type { EvidenceBasis } from '@/lib/energy/engine/basis'
import { card, label, input, muted, h2, Btn, BASIS_OPTIONS } from './ui'

type ModelKind = ProfileDevice['load']['kind']

const MODEL_OPTIONS: { value: ModelKind; label: string; help: string }[] = [
  { value: 'steady', label: 'Steady load', help: 'Draws about the same power while on — lights, fans, routers, TVs, chargers.' },
  { value: 'cycling', label: 'Cycling (fridge / freezer)', help: 'A compressor that switches on and off. Uses running watts × the share of time it runs.' },
  { value: 'cooling', label: 'Air conditioner', help: 'Needs electrical input watts from the label, or BTU/h plus the EER. BTU/h alone is cooling output, not electricity.' },
  { value: 'measured_energy', label: 'Meter reading (kWh)', help: 'An energy reading from a plug-in meter over a known number of hours. The strongest evidence.' },
]

const CATEGORY_LABEL: Record<(typeof DEVICE_CATEGORIES)[number], string> = {
  cooling: 'Cooling',
  refrigeration: 'Refrigeration',
  water: 'Water heating / pumping',
  lighting: 'Lighting',
  electronics: 'Electronics',
  networking: 'Internet / networking',
  medical: 'Medical',
  motor: 'Motor / pump / tool',
  cooking: 'Cooking',
  other: 'Other',
}

interface NumField {
  value: string
  basis: EvidenceBasis
}
const nf = (basis: EvidenceBasis = 'customer_entered'): NumField => ({ value: '', basis })

function Num({ id, text, f, set, unit, withBasis = true }: { id: string; text: string; f: NumField; set: (f: NumField) => void; unit?: string; withBasis?: boolean }) {
  return (
    <div>
      <label htmlFor={id} style={label}>
        {text} {unit && <span style={{ ...muted, fontSize: 12 }}>({unit})</span>}
      </label>
      <div style={{ display: 'grid', gridTemplateColumns: withBasis ? '1fr 1fr' : '1fr', gap: 8 }}>
        <input id={id} inputMode="decimal" style={input} value={f.value} onChange={(e) => set({ ...f, value: e.target.value })} />
        {withBasis && (
          <select aria-label={`${text} — where this number came from`} style={input} value={f.basis} onChange={(e) => set({ ...f, basis: e.target.value as EvidenceBasis })}>
            {BASIS_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        )}
      </div>
    </div>
  )
}

export interface DevicePreset {
  name: string
  category: ProfileDevice['category']
  model: ModelKind
  motor?: boolean
  btu?: number
  inverter?: boolean
  hint?: string
}

const ev = (f: NumField) => (f.value.trim() === '' ? undefined : { value: Number(f.value), basis: f.basis })

/** Add one device to the profile. Unknown values stay blank — the engine will ask for them rather than guess. */
function fromEv(e: { value: number; basis: EvidenceBasis } | undefined, fallback: EvidenceBasis): NumField {
  return e ? { value: String(e.value), basis: e.basis } : nf(fallback)
}

/**
 * Add or edit one device. Unknown values stay blank — the engine will ask for
 * them rather than guess. `initial` prefills the form; `preset` starts a new
 * device of a given kind (e.g. an air conditioner from Quick add).
 */
export default function DeviceForm({
  onAdd,
  onCancel,
  initial,
  preset,
}: {
  onAdd: (d: ProfileDevice) => void
  onCancel: () => void
  initial?: ProfileDevice
  preset?: DevicePreset
}) {
  const L = initial?.load
  const M: DeviceMeta = (L && 'meta' in L ? L.meta : undefined) ?? {}
  const [brand, setBrand] = useState(initial?.brand ?? '')
  const [makeModel, setMakeModel] = useState(initial?.model ?? '')
  const [rated, setRated] = useState(M.ratedWatts != null ? String(M.ratedWatts) : '')
  const [pf, setPf] = useState(M.powerFactor != null ? String(M.powerFactor) : '')
  const [tou, setTou] = useState<NonNullable<DeviceMeta>['timeOfUse'] | ''>(M.timeOfUse ?? '')
  const [crit, setCrit] = useState<NonNullable<DeviceMeta>['criticality'] | ''>(M.criticality ?? '')
  const [months, setMonths] = useState(M.monthsPerYear != null ? String(M.monthsPerYear) : '')
  const [inverter, setInverter] = useState<boolean | null>(M.inverter ?? preset?.inverter ?? null)
  const [loadFrac, setLoadFrac] = useState(fromEv(L?.kind === 'cooling' && L.averageLoadFraction ? { ...L.averageLoadFraction, value: Math.round(L.averageLoadFraction.value * 100) } : undefined, 'measured'))
  const [name, setName] = useState(initial?.name ?? preset?.name ?? '')
  const [category, setCategory] = useState<ProfileDevice['category']>(initial?.category ?? preset?.category ?? 'electronics')
  const [quantity, setQuantity] = useState(String(initial?.quantity ?? 1))
  const [model, setModel] = useState<ModelKind>(L?.kind ?? preset?.model ?? 'steady')
  const [watts, setWatts] = useState(fromEv(L?.kind === 'steady' ? L.watts : L?.kind === 'cycling' ? L.runningWatts : undefined, 'manufacturer'))
  const [nameplate, setNameplate] = useState(L?.kind === 'steady' && L.wattsKind === 'nameplate_max')
  const [hours, setHours] = useState(fromEv(L?.kind === 'steady' || L?.kind === 'cooling' ? L.hoursPerDay : undefined, 'customer_entered'))
  const [duty, setDuty] = useState(fromEv(L?.kind === 'cycling' ? L.dutyCyclePct : undefined, 'assumed'))
  const [inputW, setInputW] = useState(fromEv(L?.kind === 'cooling' ? L.inputWatts : undefined, 'manufacturer'))
  const [btu, setBtu] = useState(L?.kind === 'cooling' ? fromEv(L.capacityBtuh, 'manufacturer') : preset?.btu ? { value: String(preset.btu), basis: 'manufacturer' as EvidenceBasis } : nf('manufacturer'))
  const [eer, setEer] = useState(fromEv(L?.kind === 'cooling' ? L.eer : undefined, 'manufacturer'))
  const [kwh, setKwh] = useState(L?.kind === 'measured_energy' ? String(L.kwh) : '')
  const [overHours, setOverHours] = useState(L?.kind === 'measured_energy' ? String(L.overHours) : '')
  const [motor, setMotor] = useState(initial?.motorLoad ?? preset?.motor ?? false)
  const [startup, setStartup] = useState(fromEv(initial?.startupWatts, 'manufacturer'))
  const [error, setError] = useState<string | null>(null)

  function submit(e: FormEvent) {
    e.preventDefault()
    let load: Record<string, unknown> = {}
    const h = ev(hours) ?? { value: NaN, basis: hours.basis }
    const frac = ev(loadFrac)
    if (model === 'steady') load = { kind: 'steady', watts: ev(watts), wattsKind: nameplate ? 'nameplate_max' : 'average', hoursPerDay: h }
    if (model === 'cycling') load = { kind: 'cycling', runningWatts: ev(watts), dutyCyclePct: ev(duty) }
    if (model === 'cooling') load = { kind: 'cooling', inputWatts: ev(inputW), capacityBtuh: ev(btu), eer: ev(eer), hoursPerDay: h, averageLoadFraction: frac ? { ...frac, value: frac.value / 100 } : undefined }
    if (model === 'measured_energy') load = { kind: 'measured_energy', kwh: Number(kwh), overHours: Number(overHours) }
    const num = (v: string) => (v.trim() === '' ? undefined : Number(v))
    const meta: DeviceMeta = {
      ratedWatts: num(rated),
      powerFactor: num(pf),
      timeOfUse: tou || undefined,
      criticality: crit || undefined,
      monthsPerYear: num(months),
      inverter: model === 'cooling' && inverter != null ? inverter : undefined,
    }
    if (Object.values(meta).some((v) => v !== undefined)) load.meta = meta
    const candidate = {
      clientId: initial?.clientId ?? newClientId('dev'),
      brand: brand.trim() || undefined,
      model: makeModel.trim() || undefined,
      notes: initial?.notes,
      name,
      category,
      quantity: Number(quantity),
      load,
      motorLoad: motor,
      startupWatts: motor ? ev(startup) : undefined,
    }
    const parsed = deviceSchema.safeParse(candidate)
    if (!parsed.success) {
      const path = parsed.error.issues[0]?.path.join(' › ') ?? ''
      setError(`Please check ${path || 'the form'} — every number must be filled in and zero or more.`)
      return
    }
    onAdd(parsed.data)
  }

  const help = MODEL_OPTIONS.find((m) => m.value === model)?.help
  const presetHint = !initial ? preset?.hint : undefined

  return (
    <form onSubmit={submit} style={{ ...card, display: 'grid', gap: 16 }} aria-labelledby="add-device-title">
      <h3 id="add-device-title" style={h2}>
        {initial ? `Edit ${initial.name}` : 'Add equipment'}
      </h3>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(180px,1fr))', gap: 12 }}>
        <div>
          <label htmlFor="dev-name" style={label}>Name</label>
          <input id="dev-name" style={input} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Kitchen fridge" required />
        </div>
        <div>
          <label htmlFor="dev-cat" style={label}>Category</label>
          <select id="dev-cat" style={input} value={category} onChange={(e) => setCategory(e.target.value as ProfileDevice['category'])}>
            {DEVICE_CATEGORIES.map((c) => (
              <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="dev-qty" style={label}>How many</label>
          <input id="dev-qty" inputMode="numeric" style={input} value={quantity} onChange={(e) => setQuantity(e.target.value)} />
        </div>
      </div>

      <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
        <legend style={label}>How it uses power</legend>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {MODEL_OPTIONS.map((o) => (
            <label key={o.value} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 12px', borderRadius: 999, border: model === o.value ? '1.5px solid var(--ke-green-400)' : '1px solid rgb(var(--ke-fg-rgb) / .18)', cursor: 'pointer', fontSize: 13 }}>
              <input type="radio" name="model" value={o.value} checked={model === o.value} onChange={() => setModel(o.value)} />
              {o.label}
            </label>
          ))}
        </div>
        {help && <p style={{ ...muted, margin: '8px 0 0' }}>{help}</p>}
        {presetHint && <p role="note" style={{ margin: '8px 0 0', fontSize: 13.5, color: 'var(--ke-amber-text)' }}>{presetHint}</p>}
      </fieldset>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(260px,1fr))', gap: 12 }}>
        {model === 'steady' && (
          <>
            <Num id="dev-w" text="Power while on" unit="W" f={watts} set={setWatts} />
            <Num id="dev-h" text="Hours on per day" unit="h" f={hours} set={setHours} />
            <label style={{ ...muted, display: 'flex', gap: 8, alignItems: 'center' }}>
              <input type="checkbox" checked={nameplate} onChange={(e) => setNameplate(e.target.checked)} /> The watts figure is the label’s maximum, not a measured average
            </label>
          </>
        )}
        {model === 'cycling' && (
          <>
            <Num id="dev-rw" text="Running watts (compressor on)" unit="W" f={watts} set={setWatts} />
            <Num id="dev-duty" text="Share of time the compressor runs" unit="%" f={duty} set={setDuty} />
            <p style={{ ...muted, margin: 0 }}>Unsure? Many household fridges run 35–60% of the time depending on age and seals — mark it “Assumed” so the result shows the uncertainty.</p>
          </>
        )}
        {model === 'cooling' && (
          <>
            <Num id="dev-in" text="Electrical input" unit="W" f={inputW} set={setInputW} />
            <Num id="dev-btu" text="Cooling capacity (optional)" unit="BTU/h" f={btu} set={setBtu} />
            <Num id="dev-eer" text="EER (optional, with BTU/h)" f={eer} set={setEer} />
            <Num id="dev-ch" text="Hours running per day" unit="h" f={hours} set={setHours} />
            <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
              <legend style={label}>Inverter type?</legend>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {([[true, 'Inverter'], [false, 'Non-inverter'], [null, 'Not sure']] as const).map(([v, t]) => (
                  <label key={t} style={{ ...muted, display: 'inline-flex', gap: 6, alignItems: 'center' }}>
                    <input type="radio" name="inverter" checked={inverter === v} onChange={() => setInverter(v)} /> {t}
                  </label>
                ))}
              </div>
              <p style={{ ...muted, margin: '6px 0 0', fontSize: 12.5 }}>Inverter units slow down instead of switching off, so they usually average well below their rated input. If you’ve metered it, enter the share below; otherwise we use a wide 50–100% range.</p>
            </fieldset>
            <Num id="dev-frac" text="Measured average, as a share of rated input (optional)" unit="%" f={loadFrac} set={setLoadFrac} />
          </>
        )}
        {model === 'measured_energy' && (
          <>
            <div>
              <label htmlFor="dev-kwh" style={label}>Meter reading <span style={{ ...muted, fontSize: 12 }}>(kWh)</span></label>
              <input id="dev-kwh" inputMode="decimal" style={input} value={kwh} onChange={(e) => setKwh(e.target.value)} />
            </div>
            <div>
              <label htmlFor="dev-over" style={label}>Over how many hours</label>
              <input id="dev-over" inputMode="decimal" style={input} value={overHours} onChange={(e) => setOverHours(e.target.value)} />
            </div>
          </>
        )}
      </div>

      <div style={{ display: 'grid', gap: 10 }}>
        <label style={{ ...muted, display: 'flex', gap: 8, alignItems: 'center' }}>
          <input type="checkbox" checked={motor} onChange={(e) => setMotor(e.target.checked)} /> Has a motor or compressor (needs extra power to start)
        </label>
        {motor && <Num id="dev-su" text="Startup watts (leave blank if unknown)" unit="W" f={startup} set={setStartup} />}
      </div>

      <details style={{ borderTop: '1px solid var(--ke-dark-hairline)', paddingTop: 12 }}>
        <summary style={{ cursor: 'pointer', color: 'var(--ke-ink-strong)', fontSize: 14, fontWeight: 600 }}>More details (optional)</summary>
        <p style={{ ...muted, margin: '6px 0 10px', fontSize: 12.5 }}>These describe the appliance for planning — they don’t change the energy figures above.</p>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(200px,1fr))', gap: 12 }}>
          <div><label htmlFor="dev-brand" style={label}>Make</label><input id="dev-brand" style={input} value={brand} onChange={(e) => setBrand(e.target.value)} /></div>
          <div><label htmlFor="dev-model" style={label}>Model</label><input id="dev-model" style={input} value={makeModel} onChange={(e) => setMakeModel(e.target.value)} /></div>
          <div><label htmlFor="dev-rated" style={label}>Rated watts on the label <span style={{ ...muted, fontSize: 12 }}>(W)</span></label><input id="dev-rated" inputMode="decimal" style={input} value={rated} onChange={(e) => setRated(e.target.value)} /></div>
          <div><label htmlFor="dev-pf" style={label}>Power factor <span style={{ ...muted, fontSize: 12 }}>(0.1–1, if on the label)</span></label><input id="dev-pf" inputMode="decimal" style={input} value={pf} onChange={(e) => setPf(e.target.value)} /></div>
          <div>
            <label htmlFor="dev-tou" style={label}>Mostly used</label>
            <select id="dev-tou" style={input} value={tou} onChange={(e) => setTou(e.target.value as typeof tou)}>
              <option value="">—</option><option value="day">Daytime</option><option value="evening">Evening</option><option value="night">Overnight</option><option value="all_day">All day</option>
            </select>
          </div>
          <div>
            <label htmlFor="dev-crit" style={label}>In an outage it is</label>
            <select id="dev-crit" style={input} value={crit} onChange={(e) => setCrit(e.target.value as typeof crit)}>
              <option value="">—</option><option value="essential">Essential</option><option value="important">Important</option><option value="optional">Can wait</option>
            </select>
          </div>
          <div><label htmlFor="dev-months" style={label}>Months a year in use <span style={{ ...muted, fontSize: 12 }}>(0–12)</span></label><input id="dev-months" inputMode="numeric" style={input} value={months} onChange={(e) => setMonths(e.target.value)} /></div>
        </div>
      </details>

      {error && <p role="alert" style={{ color: 'var(--ke-danger-text)', margin: 0, fontSize: 13.5 }}>{error}</p>}
      <div style={{ display: 'flex', gap: 10 }}>
        <Btn type="submit">{initial ? 'Save changes' : 'Add to profile'}</Btn>
        <Btn variant="ghost" onClick={onCancel}>Cancel</Btn>
      </div>
    </form>
  )
}
