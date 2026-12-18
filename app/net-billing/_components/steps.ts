/**
 * The general path to a grid-connected solar system with net billing in
 * Jamaica. Deliberately general: JPS publishes the current application
 * forms, fees, size limits and credit terms, and the OUR regulates them —
 * the page links to both instead of restating figures that change.
 * OWNER REVIEW: confirm this wording against JPS's current process.
 */
export interface NetBillingStep {
  id: string
  title: string
  body: string
  /** What the customer should have in hand at the end of the step. */
  outcome: string
}

export const NET_BILLING_STEPS: NetBillingStep[] = [
  {
    id: 'size',
    title: 'Size the system and get quotes',
    body: 'Start from your JPS bills (a year if you can) and your roof. Ask installers to size the system to your own use — net billing credits exported power, but the terms decide what that credit is worth.',
    outcome: 'Written quotes that state panel and inverter models, system size (kW) and price.',
  },
  {
    id: 'installer',
    title: 'Choose a licensed installer and a grid-tie inverter',
    body: 'The wiring must be done by a licensed electrician, and the inverter must be a grid-interactive model JPS accepts. Ask the installer to confirm both in writing.',
    outcome: 'A signed contract naming the licensed electrician and the inverter model.',
  },
  {
    id: 'apply',
    title: 'Apply to JPS before connecting',
    body: 'Submit JPS’s application for connecting a customer-owned generator / net billing, with the system details from your installer. Don’t connect to the grid before JPS approves it.',
    outcome: 'Your application reference and the date you submitted it.',
  },
  {
    id: 'install',
    title: 'Install',
    body: 'The installer fits the panels, inverter and safety disconnects. Keep the datasheets and the installer’s test results.',
    outcome: 'Installation finished; datasheets and test sheet saved.',
  },
  {
    id: 'inspect',
    title: 'Government Electrical Inspectorate inspection',
    body: 'The electrical work is inspected and certified before JPS will connect it. Your electrician normally arranges this.',
    outcome: 'The inspection certificate.',
  },
  {
    id: 'meter',
    title: 'JPS review, agreement and meter change',
    body: 'JPS reviews the application and certificate, you sign the agreement, and JPS changes your meter to one that measures power both ways.',
    outcome: 'A signed agreement and the date the new meter went in.',
  },
  {
    id: 'bill',
    title: 'Check your first bills',
    body: 'Your bill should now show energy imported and exported. Compare the first few against your agreement — the Bill Explainer helps with the imported side.',
    outcome: 'First net-billing bill checked.',
  },
]

export const OFFICIAL_LINKS = [
  { href: 'https://www.jpsco.com/', label: 'JPS — current application forms, requirements and fees' },
  { href: 'https://our.org.jm/', label: 'Office of Utilities Regulation (OUR) — rules for net billing and customer rights' },
]

/**
 * Dated source register (audit §20.2a). `published` comes from the source
 * itself; `lastChecked` is when our team last confirmed the guide still
 * matches it — null until someone has, and the page says so.
 */
export interface RegisterEntry {
  title: string
  publisher: string
  url: string
  covers: string
  published: string | null
  lastChecked: string | null
}
export const SOURCE_REGISTER: RegisterEntry[] = [
  { title: 'Customer-owned generation and net billing', publisher: 'JPS', url: 'https://www.jpsco.com/', covers: 'Application forms, technical requirements, fees, the standard agreement and credit terms', published: null, lastChecked: null },
  { title: 'Net billing rules and customer rights', publisher: 'Office of Utilities Regulation (OUR)', url: 'https://our.org.jm/', covers: 'Regulation of the net billing arrangement and JPS’s obligations', published: null, lastChecked: null },
  { title: 'New electricity regulations approved (Government Electrical Regulator)', publisher: 'Jamaica Information Service', url: 'https://jis.gov.jm/new-electricity-regulations-approved-by-the-house/', covers: 'Inspection and certification of electrical installations', published: null, lastChecked: null },
  { title: 'PV licences and processes in Jamaica (fact sheet)', publisher: 'Cadmus / USAID', url: 'https://cadmusgroup.com/wp-content/uploads/2024/03/SESR-Jamaica_Factsheet_PV-Licenses-and-Processes.pdf', covers: 'Licences, inspection and the steps to connect', published: '2024-01', lastChecked: null },
  { title: 'Government waives electricity licence requirement for solar tax credit', publisher: 'Our Today', url: 'https://our.today/government-waives-electricity-licence-requirement-for-solar-tax-credit/', covers: 'Tax credit eligibility change', published: '2025-03', lastChecked: null },
]

/** Who keeps this guide current and how often (audit §20.2d). */
export const CONTENT_REVIEW = {
  owner: 'Kingston Energies energy services team',
  everyMonths: 3,
  /** Set when the owner has checked every step and source against the current JPS and OUR documents. */
  lastReviewed: null as string | null,
}

/**
 * Documents commonly asked for (audit §20.2b). General — JPS sets the
 * current list, so the page says to confirm it.
 */
export const DOCUMENTS: { id: string; label: string; from: string }[] = [
  { id: 'account', label: 'Your JPS account number and a recent bill', from: 'You' },
  { id: 'id', label: 'Proof you own the property, or the owner’s written permission', from: 'You' },
  { id: 'form', label: 'JPS application form for customer-owned generation, signed', from: 'JPS / you' },
  { id: 'design', label: 'System design: size (kW), single-line diagram and site plan', from: 'Installer' },
  { id: 'datasheets', label: 'Inverter and panel datasheets, including the inverter’s grid certification', from: 'Installer' },
  { id: 'electrician', label: 'Licensed electrician’s details', from: 'Installer' },
  { id: 'certificate', label: 'Electrical inspection certificate', from: 'Inspector' },
  { id: 'agreement', label: 'Signed net billing agreement', from: 'JPS / you' },
]
