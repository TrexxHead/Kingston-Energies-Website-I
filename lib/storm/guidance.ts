/** Shared by the Storm Ready page and the offline preparedness pack. */

// Widely published safety guidance (ODPEM, JPS, US CDC on carbon monoxide).
export const SAFETY = [
  { h: 'Generators', items: ['Run a generator outdoors only — never in a house, garage or on a veranda near open windows. Exhaust carbon monoxide can kill without warning.', 'Never connect a generator to your house wiring without a proper transfer switch installed by a licensed electrician — it can back-feed the lines and kill line workers.', 'Turn it off and let it cool before refuelling.'] },
  { h: 'After the storm', items: ['Stay away from downed or low-hanging power lines and anything touching them, including water. Report them to JPS.', 'Don’t switch on equipment that got wet until an electrician has checked it.', 'Turn off large appliances before the power returns, then switch them back on one at a time.'] },
]

/** Official sources for live watches, warnings and shelters. */
export const OFFICIAL = [
  { href: 'https://www.metservice.gov.jm/', label: 'Jamaica Meteorological Service — watches & warnings for Jamaica' },
  { href: 'https://www.odpem.org.jm/', label: 'ODPEM — shelters, evacuation and recovery' },
  { href: 'https://www.nhc.noaa.gov/', label: 'National Hurricane Center — forecast cones & advisories' },
]
