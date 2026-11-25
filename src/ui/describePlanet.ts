import { isHabitable } from '../systems/habitability'
import { GAME_MASS_PER_SUN } from '../systems/star'
import type { MoonSpec, PlanetClass, PlanetLock, PlanetSpec, PlanetState, StarLight, SystemSpec } from '../systems/types'
import type { MoonKind } from '../surface/moons'
import { formatEarthYears, formatOrbit, keplerYears } from './timeScale'
import { formatSignificant, MINUS } from './describeFormat'
import type { CardNaming } from './describeKind'

export const PLANET_CLASS_LABEL: Record<PlanetClass, string> = {
  lava: 'LAVA WORLD',
  desert: 'DESERT WORLD',
  ocean: 'OCEAN WORLD',
  temperate: 'TEMPERATE WORLD',
  frozen: 'FROZEN WORLD',
  'super-earth': 'SUPER-EARTH',
  'gas-giant': 'GAS GIANT',
  'ice-giant': 'ICE GIANT',
  barren: 'BARREN WORLD',
  greenhouse: 'GREENHOUSE WORLD',
  'sub-neptune': 'SUB-NEPTUNE',
  'hot-jupiter': 'HOT JUPITER',
  'icy-ocean': 'ICY OCEAN WORLD',
}

const JUPITER_IN_EARTHS = 318

const JUPITER_LABEL_FROM_EARTHS = 100

const LIQUID_WATER_MAX_K = 373.15

const KELVIN_TO_CELSIUS = 273.15

/* A world this close inside the zone's hot edge, within about 5 K of it, is still mild: its star has just brightened past the edge. */
const NEAR_HOT_EDGE = 0.96

const COLD_CLASS_LABEL: Partial<Record<PlanetClass, string>> = {
  temperate: 'COLD WORLD · WATER POSSIBLE',
  ocean: 'COLD OCEAN WORLD · WATER MAYBE ICE',
}

const IN_ZONE_SHORTFALL: Partial<Record<PlanetClass, string>> = {
  desert: 'TOO DRY',
  barren: 'TOO DRY',
  lava: 'TOO HOT',
  greenhouse: 'TOO HOT',
  'gas-giant': 'NO SURFACE',
  'ice-giant': 'NO SURFACE',
  'hot-jupiter': 'NO SURFACE',
  'sub-neptune': 'NO SURFACE',
}

const LOCK_SUFFIX: Record<PlanetLock, string> = { free: '', locked: ' · LOCKED', resonant: ' · 3:2 LOCK' }

/* A small locked world in the zone is not habitable: its air freezes out on the night side. */
function shortfallOf(st: PlanetState): string {
  if (st.nightFrozen === true && (st.cls === 'temperate' || st.cls === 'ocean')) {
    return 'AIR FREEZES ON NIGHT SIDE'
  }
  return IN_ZONE_SHORTFALL[st.cls] ?? 'TOO COLD'
}

export function planetClassLabel(cls: PlanetClass, tempK: number): string {
  const cold = COLD_CLASS_LABEL[cls]
  return cold !== undefined && tempK < KELVIN_TO_CELSIUS ? cold : PLANET_CLASS_LABEL[cls]
}

export interface PlanetCardLines {
  title: string
  naming?: CardNaming
  cls: string
  mass: string
  radius: string
  orbit: string
  year: string
  temp: string
  zone: string
  moons: string
  host: string
  impact?: string
  life?: string
  lifeStep?: string
  lifeSpan?: string
}

export interface MoonCardLines {
  title: string
  naming?: CardNaming
  type: string
  parent: string
  size: string
  period: string
}

export const MOON_TYPE_LABEL: Record<MoonKind, string> = {
  barren: 'BARREN MOON',
  icy: 'ICY MOON',
  volcanic: 'VOLCANIC MOON',
}

export function moonCardLines(moon: MoonSpec, parentName: string, parentYears: number, parentPeriod: number, kind: MoonKind): MoonCardLines {
  return {
    title: moon.name,
    type: `TYPE ${MOON_TYPE_LABEL[kind]}`,
    parent: `ORBITS ${parentName}`,
    size: `RADIUS ${formatSignificant(moon.radiusEarth)} EARTH`,
    period: `PERIOD ${formatOrbit((moon.period * parentYears) / parentPeriod)}`,
  }
}

function celsiusText(tempK: number): string {
  const celsius = Math.round(tempK - KELVIN_TO_CELSIUS)
  return celsius < 0 ? `${MINUS}${-celsius}` : String(celsius)
}

export function massLabel(massEarth: number): string {
  if (massEarth >= JUPITER_LABEL_FROM_EARTHS) {
    return `MASS ${formatSignificant(massEarth)} EARTH · ${formatSignificant(massEarth / JUPITER_IN_EARTHS)} JUPITER`
  }
  return `MASS ${formatSignificant(massEarth)} EARTH`
}

function zoneLabel(st: PlanetState, light?: Pick<StarLight, 'hzInnerAU'>): string {
  if (st.inHabitableZone) {
    return isHabitable(st) ? 'IN HABITABLE ZONE' : `IN ZONE · ${shortfallOf(st)}`
  }
  const tooHot = light !== undefined ? st.aAU < light.hzInnerAU : st.tempK > LIQUID_WATER_MAX_K
  if (!tooHot) {
    return 'OUTSIDE HABITABLE ZONE · TOO COLD'
  }
  return light !== undefined && st.aAU >= light.hzInnerAU * NEAR_HOT_EDGE ? 'OUTSIDE HABITABLE ZONE · WARMING' : 'OUTSIDE HABITABLE ZONE · TOO HOT'
}

export function planetCardLines(
  p: PlanetSpec,
  st: PlanetState,
  hostName: string,
  light?: Pick<StarLight, 'hzInnerAU'>,
  starGameMass: number = GAME_MASS_PER_SUN,
  impact?: string,
): PlanetCardLines {
  return {
    title: p.name,
    cls: `${planetClassLabel(st.cls, st.tempK)}${LOCK_SUFFIX[st.lock ?? 'free']}`,
    mass: massLabel(p.massEarth),
    radius: `RADIUS ${formatSignificant(p.radiusEarth)} EARTH`,
    orbit: `ORBIT ${formatSignificant(st.aAU)}× EARTH'S`,
    year: `YEAR ${formatEarthYears(keplerYears(st.aAU, starGameMass))}`,
    temp: `TEMP ${Math.round(st.tempK)} K (${celsiusText(st.tempK)} °C)`,
    zone: zoneLabel(st, light),
    moons: `MOONS ${p.moons.length}`,
    host: `ORBITS ${hostName}`,
    ...(impact === undefined ? {} : { impact: impact.toUpperCase() }),
  }
}

export function systemSummary(spec: SystemSpec, states: readonly PlanetState[], forming = 0): string {
  const total = spec.planets.length - forming
  if (spec.planets.length === 0) {
    return 'NO PLANETS'
  }
  const pending = forming > 0 ? ` · ${forming} FORMING` : ''
  if (total === 0) {
    return `NO PLANETS YET${pending}`
  }
  const left = states.length
  const head = left === total ? `PLANETS ${total}` : `PLANETS ${left} LEFT OF ${total}`
  if (left === 0) {
    return `${head} · ALL LOST${pending}`
  }
  const habitable = states.filter((st) => isHabitable(st)).length
  if (habitable > 0) {
    return `${head} · ${habitable} HABITABLE${pending}`
  }
  const inZone = states.filter((st) => st.inHabitableZone).length
  const tail = inZone === 0 ? 'NONE HABITABLE' : `${inZone} IN THE ZONE, NONE HABITABLE`
  return `${head} · ${tail}${pending}`
}
