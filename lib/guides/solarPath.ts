/**
 * Going Solar learning pathway (audit §20.1): twelve short lessons, each
 * with a worked example, a simple diagram, one knowledge check and an
 * action on the visitor's own situation. Figures are either arithmetic the
 * reader can follow or labelled "typical"; Jamaica-specific rules point to
 * the same sources as the guide above them.
 */

export type Diagram =
  | { kind: 'flow'; steps: string[] }
  | { kind: 'flows'; rows: { label: string; steps: string[] }[] }
  | { kind: 'bars'; unit: string; items: { label: string; value: number }[] }
  | { kind: 'label'; fields: { k: string; v: string; note: string }[] }
  | { kind: 'timeline'; steps: string[] }

export interface Lesson {
  id: string
  title: string
  summary: string[]
  example: { title: string; lines: string[] }
  diagram: Diagram
  quiz: { q: string; options: string[]; answer: number; why: string }
  action: { label: string; href: string; personal?: 'estimate' | 'bill' | 'backup' }
}

export const SOLAR_PATH: Lesson[] = [
  {
    id: 'fundamentals',
    title: 'How solar makes your power',
    summary: [
      'Panels turn sunlight into direct current (DC). An inverter turns that into the alternating current (AC) your sockets use, and decides where it goes: your home first, then a battery, then — if you’re approved — the grid.',
      'Output follows the sun: nothing at night, little at dawn and dusk, most around midday, less on cloudy days. That is why a design starts from your location’s sunshine, month by month.',
    ],
    example: { title: 'A 5 kW system on a 5-sun-hour day', lines: ['5 kW × 5 sun hours = 25 kWh in theory', 'Heat, dust, wiring and the inverter take about a quarter', '≈ 19 kWh reaches your sockets'] },
    diagram: { kind: 'flow', steps: ['Sunlight', 'Panels (DC)', 'Inverter', 'Your home (AC)', 'Battery / grid'] },
    quiz: { q: 'What does the inverter do?', options: ['Stores power for the night', 'Turns the panels’ DC into AC for your home and directs it', 'Makes the panels produce more in cloud'], answer: 1, why: 'The inverter converts DC to AC and decides where the power goes. A battery stores it.' },
    action: { label: 'See what your roof could make', href: '/solar', personal: 'estimate' },
  },
  {
    id: 'spec-sheet',
    title: 'Reading a panel’s spec sheet',
    summary: [
      'The headline watts (Wp) are measured at a 25 °C cell temperature in a lab (“STC”). On a Jamaican roof, cells run much hotter, and every degree above 25 °C costs a little output — the temperature coefficient tells you how much.',
      'Also on the sheet: open-circuit voltage (Voc), which matters for string design; efficiency, which matters only if roof space is tight; and the product and performance warranty years.',
    ],
    example: { title: 'A 400 W panel at 60 °C', lines: ['Temperature coefficient −0.35% per °C (a common figure)', '60 °C − 25 °C = 35 °C above the lab test', '400 W × (1 − 0.0035 × 35) ≈ 351 W'] },
    diagram: {
      kind: 'label',
      fields: [
        { k: 'Pmax (Wp)', v: '400 W', note: 'At 25 °C cells — the lab figure' },
        { k: 'Voc', v: 'e.g. 37 V', note: 'Rises on cool mornings — check against the inverter' },
        { k: 'Temp. coefficient', v: '−0.35 %/°C', note: 'Output lost per °C above 25 °C' },
        { k: 'Warranty', v: 'product / performance', note: 'Two different promises — see lesson 9' },
      ],
    },
    quiz: { q: 'A 400 W panel with −0.35%/°C has cells at 60 °C. About how much does it make in full sun?', options: ['400 W', 'About 351 W', 'About 260 W'], answer: 1, why: '35 °C above the 25 °C test × 0.35% = 12.25% less: 400 × 0.8775 ≈ 351 W.' },
    action: { label: 'Compare panels’ verified specs', href: '/shop' },
  },
  {
    id: 'kw-kwh',
    title: 'kW and kWh — power and energy',
    summary: [
      'kW is how hard something draws power right now — like how fast water flows from a tap. kWh is how much energy it used over time — the water in the bucket. Your bill counts kWh; an inverter or battery has a kW limit.',
      'Both matter: a battery can hold plenty of kWh and still be unable to run a 2.5 kW kettle if its output is only 2 kW.',
    ],
    example: { title: 'Everyday sums', lines: ['1,000 W iron for 30 minutes = 1 kW × 0.5 h = 0.5 kWh', '150 W fridge compressor running 12 h = 1.8 kWh', '2 kW AC for 3 h = 6 kWh'] },
    diagram: { kind: 'bars', unit: 'kWh', items: [{ label: 'Iron, 30 min', value: 0.5 }, { label: 'Fridge, a day', value: 1.8 }, { label: 'AC, 3 hours', value: 6 }] },
    quiz: { q: 'A 2 kW air conditioner runs for 3 hours. How much energy is that?', options: ['2 kWh', '6 kWh', '0.67 kWh'], answer: 1, why: 'Energy = power × time: 2 kW × 3 h = 6 kWh.' },
    action: { label: 'Read your bill in kWh', href: '/bill-explainer', personal: 'bill' },
  },
  {
    id: 'system-types',
    title: 'Grid-tied, hybrid and off-grid',
    summary: [
      'A grid-tied system without a battery shuts down in an outage — by law, so it can’t feed power into lines that line workers are repairing. It lowers the bill but doesn’t keep the lights on.',
      'A hybrid adds a battery and keeps chosen circuits running in an outage. Off-grid has no JPS connection at all, so it must be sized for the cloudiest season.',
    ],
    example: { title: 'An outage at 7 pm', lines: ['Grid-tied: off until JPS returns', 'Hybrid: fridge, lights and router keep running from the battery', 'Off-grid: runs as normal, if the battery was sized for it'] },
    diagram: {
      kind: 'flows',
      rows: [
        { label: 'Grid-tied', steps: ['Panels', 'Inverter', 'Home ⇄ JPS'] },
        { label: 'Hybrid', steps: ['Panels', 'Hybrid inverter', 'Home + battery ⇄ JPS'] },
        { label: 'Off-grid', steps: ['Panels', 'Inverter', 'Home + battery'] },
      ],
    },
    quiz: { q: 'Does a grid-tied system with no battery keep your lights on in an outage?', options: ['Yes, while the sun shines', 'No — it switches off with the grid', 'Only at night'], answer: 1, why: 'Grid-tied inverters must stop when the grid is down, even in full sun.' },
    action: { label: 'Design a system for your goals', href: '/solar/design' },
  },
  {
    id: 'batteries',
    title: 'Batteries and storage',
    summary: [
      'Most new home systems use lithium iron phosphate (LFP): light, long-lived and able to use most of their capacity. Lead-acid is cheaper upfront but should only be drained part-way, so you need about twice the size for the same usable energy.',
      'Check two numbers: usable kWh (how much energy) and output kW (what it can run at once), plus the surge it can give a motor starting.',
    ],
    example: { title: '10 kWh on the label', lines: ['Lead-acid, typically used to about half: ≈ 5 kWh usable', 'LFP, typically 80–90% usable: ≈ 8.5 kWh', 'Both lose a little more in the inverter'] },
    diagram: { kind: 'bars', unit: 'kWh usable (typical)', items: [{ label: 'Lead-acid 10 kWh', value: 5 }, { label: 'LFP 10 kWh', value: 8.5 }] },
    quiz: { q: 'Which matters for starting a fridge compressor?', options: ['Usable kWh', 'The surge (peak) output', 'The battery’s weight'], answer: 1, why: 'A motor needs a short burst of power to start — the surge rating covers it. kWh only says how long it lasts.' },
    action: { label: 'Check how long a backup would last', href: '/storm-ready#backup-runtime', personal: 'backup' },
  },
  {
    id: 'quotes',
    title: 'Understanding a quotation',
    summary: [
      'A good quote names every major item — panel make, model, watts and number; inverter make and kW; battery usable kWh; mounting; cabling and protection; labour; inspection and paperwork — and states the warranties and payment schedule.',
      'Compare quotes on the same scope. Price per watt is useful only when both include the same things.',
    ],
    example: { title: 'Two quotes', lines: ['A: J$1,200,000 for 5 kW with battery and approvals = J$240 per W', 'B: J$1,050,000 for 4.5 kW, no battery, approvals “extra” = J$233 per W', 'B looks cheaper per watt but covers less'] },
    diagram: { kind: 'flow', steps: ['Equipment (make, model)', 'Installation', 'Protection & cabling', 'Approvals', 'Warranties', 'Payment terms'] },
    quiz: { q: 'Two quotes have the same price per watt. What should you check next?', options: ['Nothing — they’re equal', 'Whether they include the same equipment, approvals and warranties', 'Which installer replies first'], answer: 1, why: 'Equal price per watt means little if one leaves out the battery, inspection or workmanship warranty.' },
    action: { label: 'See if it’s worth it for you', href: '/financing' },
  },
  {
    id: 'installer-questions',
    title: 'Questions to ask an installer',
    summary: [
      'Ask: Who is the licensed electrician on the job? Who arranges the Government Electrical Regulator inspection and, if you’ll export, the JPS paperwork? How is the mounting fixed to the structure, and what wind is it rated for?',
      'And after: Who honours the warranties locally? Is there monitoring, and who watches it? What happens if output drops?',
    ],
    example: { title: 'A good answer sounds like', lines: ['“Our licensed electrician signs the work; we book the inspector.”', '“Rails bolt into the rafters, rated for the wind in your area — here’s the datasheet.”', '“We service the inverter warranty here; panels go through the maker.”'] },
    diagram: { kind: 'flow', steps: ['Licence', 'Inspection', 'Mounting & wind', 'Warranties', 'Monitoring', 'After-sales'] },
    quiz: { q: 'Who must inspect and certify a solar installation in Jamaica?', options: ['Only the installer', 'A licensed electrical inspector under the Government Electrical Regulator', 'Nobody, unless it exports'], answer: 1, why: 'Every installation is inspected and certified under the GER — exporting or not.' },
    action: { label: 'Find a licensed installer', href: '/installers' },
  },
  {
    id: 'stages',
    title: 'Installation and inspection stages',
    summary: [
      'Survey → design and quote → approvals → installation → inspection and certificate → (for net billing) JPS meter change → switch-on and handover.',
      'Nothing should export power before the inspection, and a system that will sell to JPS needs its licence and contract in place first.',
    ],
    example: { title: 'Where time goes', lines: ['The install itself is often a few days', 'Inspection and paperwork can take longer — plan for it', 'Handover should include settings, documents and monitoring access'] },
    diagram: { kind: 'timeline', steps: ['Survey', 'Design & quote', 'Approvals', 'Install', 'Inspection', 'Meter (if exporting)', 'Handover'] },
    quiz: { q: 'Can a system start exporting to JPS before it has been inspected?', options: ['Yes, if the installer agrees', 'No', 'Only at weekends'], answer: 1, why: 'Inspection comes first; exporting also needs the licence and contract.' },
    action: { label: 'Book a site survey', href: '/book' },
  },
  {
    id: 'warranty',
    title: 'Judging a warranty',
    summary: [
      'Panels usually come with two promises: a product warranty against defects and a performance warranty on output after a number of years. Inverters and batteries have their own, often shorter, terms. The installer’s workmanship warranty covers the installation itself.',
      'Read who honours each one in Jamaica, what voids it (wrong installation, no surge protection), and whether labour and shipping are covered.',
    ],
    example: { title: 'A panel stops working in year 8', lines: ['Product warranty still running? The maker replaces the panel', 'Labour to swap it? Check — often not included', 'Workmanship warranty over? You may pay the installer’s visit'] },
    diagram: { kind: 'flows', rows: [{ label: 'Panels', steps: ['Product (defects)', 'Performance (output)'] }, { label: 'Inverter / battery', steps: ['Product'] }, { label: 'Installer', steps: ['Workmanship'] }] },
    quiz: { q: 'What does a panel’s performance warranty cover?', options: ['Labour to replace it', 'Its output not falling below a stated level over the years', 'Storm damage'], answer: 1, why: 'It promises output after N years; labour and storm damage are separate.' },
    action: { label: 'Keep your documents in one place', href: '/hub' },
  },
  {
    id: 'maintenance',
    title: 'Looking after it',
    summary: [
      'Dust and sea salt build up; rinse panels with plain water when output drops or after a dry, dusty spell — never climb onto a roof unsafely. Keep the inverter and battery somewhere cool and ventilated.',
      'Watch the monitoring: compare what it makes with what it should for the month. A steady fall is worth a call before it becomes a fault.',
    ],
    example: { title: 'Spotting a problem', lines: ['Expected about 600 kWh in March; it made 450', '25% short — more than weather alone usually explains', 'Check for shade, dirt, a tripped string or an inverter fault'] },
    diagram: { kind: 'flow', steps: ['Monitoring', 'Compare with expected', 'Clean / check', 'Call installer if still low'] },
    quiz: { q: 'Your system made noticeably less than expected for two months running. First step?', options: ['Ignore it — it’s the weather', 'Compare with the expected output and check for dirt, shade or a tripped breaker', 'Add more panels'], answer: 1, why: 'Check against expected output first; then look for simple causes before calling the installer.' },
    action: { label: 'Check your system’s health', href: '/solar/health' },
  },
  {
    id: 'hurricanes',
    title: 'Hurricane considerations',
    summary: [
      'Mounting should be fixed into the structure — rafters, purlins or the slab — not just the roof sheeting, with rails and clamps rated for strong wind. Ask to see the rating.',
      'Before a storm: photograph the array for insurance and follow the maker’s shutdown steps. After: panels make power whenever light hits them, so never touch damaged panels or cables — call the installer.',
    ],
    example: { title: 'After the storm', lines: ['A panel is cracked and a cable is loose', 'It is still live in daylight, even with the inverter off', 'Keep clear, photograph it, call the installer'] },
    diagram: { kind: 'timeline', steps: ['Photos & shutdown', 'Storm', 'Look from a distance', 'Installer checks', 'Switch back on'] },
    quiz: { q: 'Is a damaged panel safe to touch once the inverter is switched off?', options: ['Yes', 'No — panels make power whenever light hits them', 'Only if it’s raining'], answer: 1, why: 'Panels generate in daylight regardless of the inverter; damaged wiring can be live.' },
    action: { label: 'Get your storm plan ready', href: '/storm-ready' },
  },
  {
    id: 'misconceptions',
    title: 'Common sales misconceptions',
    summary: [
      '“It pays for itself in two years” — check the sums with your own bill. “Battery included” doesn’t mean the whole house runs in an outage — output limits what runs at once. “Sell your extra to JPS” — exported power is credited at your contract’s rate, which is well below what you pay per kWh.',
      '“No maintenance” and “bigger is always better” aren’t true either: a system sized to your use usually pays back sooner.',
    ],
    example: { title: '“Whole-house backup” with a 3 kW inverter', lines: ['Fridge 150 W + lights 100 W + AC 1,500 W + kettle 2,000 W', 'Together 3,750 W — more than 3 kW', 'It can store the energy but can’t run all of them at once'] },
    diagram: { kind: 'bars', unit: 'W', items: [{ label: 'Inverter limit', value: 3000 }, { label: 'Everything on', value: 3750 }] },
    quiz: { q: 'A quote says the battery gives “whole-house backup”. What decides whether everything can run at once?', options: ['The battery’s kWh', 'The inverter’s output (kW) and surge', 'The number of panels'], answer: 1, why: 'kWh is how long; the inverter’s kW and surge decide what can run together.' },
    action: { label: 'Check what a system should cost', href: '/solar/design' },
  },
]
