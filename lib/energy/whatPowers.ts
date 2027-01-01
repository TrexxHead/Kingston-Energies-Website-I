/**
 * "What will this power?" in three kinds of backup. Deliberately about the
 * plug and the kind of load, never a runtime: that needs the exact battery and
 * the appliance's own label, which /storm-ready works out.
 */
export type KitId = 'bank' | 'station' | 'home'

export const KITS: Record<KitId, { name: string; cannot: string }> = {
  bank: { name: 'Power bank', cannot: 'It only has USB, and this needs a wall socket.' },
  station: { name: 'Power station with a wall socket', cannot: 'Too much power for the usual portable size.' },
  home: { name: 'Home battery with an inverter', cannot: '' },
}
const ORDER: KitId[] = ['bank', 'station', 'home']

interface Need {
  /** The smallest kind that can do it. */
  least: KitId
  why: string
  /** What to check about starting or running it. */
  start?: string
  note?: Partial<Record<KitId, string>>
}

const MOTOR = 'A motor pulls several times its running power for a moment as it starts. Check the station’s surge watts against the appliance before you buy.'
const HEAT = 'Anything that makes heat empties a battery fast. Use it briefly, or cook with gas while the light is out.'

const NEEDS: Record<string, Need> = {
  charging: { least: 'bank', why: 'Charges over USB, so almost anything works.' },
  tablet: { least: 'bank', why: 'Charges over USB, but takes more from the bank than a phone.' },
  computer: { least: 'bank', why: 'Laptops with a USB-C charger can use a power bank. Desktops need a wall socket.', note: { bank: 'USB-C laptops only, and the bank must put out the watts on the laptop’s charger.' } },
  router: { least: 'station', why: 'A small, steady load, and one of the most useful things to keep on.' },
  lights: { least: 'station', why: 'LED bulbs use very little. House wiring still needs a home battery.', note: { station: 'Lamps you can plug in, not ceiling lights.' } },
  fan: { least: 'station', why: 'A small load that runs all night, so it adds up.' },
  tv: { least: 'station', why: 'Fine for a few hours of news.' },
  cameras: { least: 'station', why: 'A small load, but it has to stay on all day and night.' },
  console: { least: 'station', why: 'Draws the most while you are playing.' },
  fridge: { least: 'station', why: 'It switches on and off through the day, so the average is far below the running figure.', start: MOTOR, note: { station: 'If its surge watts cover the start.' } },
  freezer: { least: 'station', why: 'It switches on and off, and stays cold for a good while if you keep it shut.', start: MOTOR, note: { station: 'If its surge watts cover the start.' } },
  cpap: { least: 'station', why: 'Ask the maker which battery it approves, and have a second plan for a long outage.', start: 'Never rely on one battery for medical equipment.' },
  microwave: { least: 'station', why: 'Short bursts only.', start: HEAT, note: { station: 'Large stations only. Check its continuous watts.' } },
  ricecooker: { least: 'station', why: 'One pot at a time.', start: HEAT, note: { station: 'Large stations only. Check its continuous watts.' } },
  airfryer: { least: 'home', why: 'One of the hungriest things on the counter.', start: HEAT },
  kettle: { least: 'home', why: 'Quick, but very hungry.', start: HEAT },
  iron: { least: 'home', why: 'Best left until the power is back.', start: HEAT },
  washer: { least: 'home', why: 'A motor, and sometimes a heater too.', start: MOTOR },
  pump: { least: 'home', why: 'Usually wired in, and hard to start.', start: MOTOR },
  ac: { least: 'home', why: 'The biggest load in most homes. A fan gets you through the night for far less.', start: MOTOR },
}

export const kitFor = (key: string): Need => NEEDS[key] ?? { least: 'home', why: 'Check its label first.' }
export const runsOn = (key: string, kit: KitId): boolean => ORDER.indexOf(kit) >= ORDER.indexOf(kitFor(key).least)
