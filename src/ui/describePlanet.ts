import { isHabitable } from '../systems/habitability'
import { GAME_MASS_PER_SUN } from '../systems/star'
import type { MoonSpec, PlanetClass, PlanetLock, PlanetSpec, PlanetState, StarLight, SystemSpec } from '../systems/types'
import type { MoonKind } from '../surface/moons'
import { formatEarthYears, formatOrbit, keplerYears } from './timeScale'
import { formatSignificant, MINUS } from './describeFormat'
import type { CardNaming } from './describeKind'
import type { FactChip } from './factChips'
import { capitalise, lowerFirst } from './sentence'

export const PLANET_CLASS_LABEL: Record<PlanetClass, string> = {
  lava: 'Lava world',
  desert: 'Desert world',
  ocean: 'Ocean world',
  temperate: 'Temperate world',
  frozen: 'Frozen world',
  'super-earth': 'Super-Earth',
  'gas-giant': 'Gas giant',
  'ice-giant': 'Ice giant',
  barren: 'Barren world',
  greenhouse: 'Greenhouse world',
  'sub-neptune': 'Sub-Neptune',
  'hot-jupiter': 'Hot Jupiter',
  'icy-ocean': 'Icy ocean world',
}

const JUPITER_IN_EARTHS = 318

const JUPITER_LABEL_FROM_EARTHS = 100

const LIQUID_WATER_MAX_K = 373.15

const KELVIN_TO_CELSIUS = 273.15

/* A world this close inside the zone's hot edge, within about 5 K of it, is still mild: its star has just brightened past the edge. */
const NEAR_HOT_EDGE = 0.96

const COLD_CLASS_LABEL: Partial<Record<PlanetClass, string>> = {
  temperate: 'Cold world · water possible',
  ocean: 'Cold ocean world · water maybe ice',
}

const IN_ZONE_SHORTFALL: Partial<Record<PlanetClass, string>> = {
  desert: 'too dry',
  barren: 'too dry',
  lava: 'too hot',
  greenhouse: 'too hot',
  'gas-giant': 'no surface',
  'ice-giant': 'no surface',
  'hot-jupiter': 'no surface',
  'sub-neptune': 'no surface',
}

const LOCK_SUFFIX: Record<PlanetLock, string> = { free: '', locked: ' · locked', resonant: ' · 3:2 lock' }

/* A small locked world in the zone is not habitable: its air freezes out on the night side. */
function shortfallOf(st: PlanetState): string {
  if (st.nightFrozen === true && (st.cls === 'temperate' || st.cls === 'ocean')) {
    return 'air freezes on night side'
  }
  return IN_ZONE_SHORTFALL[st.cls] ?? 'too cold'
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
  /* What is rare about it: its line of story, a number in the place of its radius, and what its radius does not say. */
  mark?: { story: string; chip?: FactChip; note?: string }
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
  barren: 'Barren moon',
  icy: 'Icy moon',
  volcanic: 'Volcanic moon',
}

export function moonCardLines(moon: MoonSpec, parentName: string, parentYears: number, parentPeriod: number, kind: MoonKind): MoonCardLines {
  return {
    title: moon.name,
    type: `Type ${lowerFirst(MOON_TYPE_LABEL[kind])}`,
    parent: `Orbits ${parentName}`,
    size: `Radius ${formatSignificant(moon.radiusEarth)} Earth`,
    period: `Period ${formatOrbit((moon.period * parentYears) / parentPeriod)}`,
  }
}

function celsiusText(tempK: number): string {
  const celsius = Math.round(tempK - KELVIN_TO_CELSIUS)
  return celsius < 0 ? `${MINUS}${-celsius}` : String(celsius)
}

export function massLabel(massEarth: number): string {
  if (massEarth >= JUPITER_LABEL_FROM_EARTHS) {
    return `Mass ${formatSignificant(massEarth)} Earth · ${formatSignificant(massEarth / JUPITER_IN_EARTHS)} Jupiter`
  }
  return `Mass ${formatSignificant(massEarth)} Earth`
}

function zoneLabel(st: PlanetState, light?: Pick<StarLight, 'hzInnerAU'>): string {
  if (st.inHabitableZone) {
    return isHabitable(st) ? 'In habitable zone' : `In zone · ${shortfallOf(st)}`
  }
  const tooHot = light !== undefined ? st.aAU < light.hzInnerAU : st.tempK > LIQUID_WATER_MAX_K
  if (!tooHot) {
    return 'Outside habitable zone · too cold'
  }
  return light !== undefined && st.aAU >= light.hzInnerAU * NEAR_HOT_EDGE ? 'Outside habitable zone · warming' : 'Outside habitable zone · too hot'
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
    radius: `Radius ${formatSignificant(p.radiusEarth)} Earth`,
    orbit: `Orbit ${formatSignificant(st.aAU)}× Earth's`,
    year: `Year ${formatEarthYears(keplerYears(st.aAU, starGameMass))}`,
    temp: `Temp ${Math.round(st.tempK)} K (${celsiusText(st.tempK)} °C)`,
    zone: zoneLabel(st, light),
    moons: `Moons ${p.moons.length}`,
    host: `Orbits ${hostName}`,
    ...(impact === undefined ? {} : { impact: capitalise(impact) }),
  }
}

export function systemSummary(spec: SystemSpec, states: readonly PlanetState[], forming = 0): string {
  const total = spec.planets.length - forming
  if (spec.planets.length === 0) {
    return 'No planets'
  }
  const pending = forming > 0 ? ` · ${forming} forming` : ''
  if (total === 0) {
    return `No planets yet${pending}`
  }
  const left = states.length
  const head = left === total ? `Planets ${total}` : `Planets ${left} left of ${total}`
  if (left === 0) {
    return `${head} · all lost${pending}`
  }
  const habitable = states.filter((st) => isHabitable(st)).length
  if (habitable > 0) {
    return `${head} · ${habitable} habitable${pending}`
  }
  const inZone = states.filter((st) => st.inHabitableZone).length
  const tail = inZone === 0 ? 'none habitable' : `${inZone} in the zone, none habitable`
  return `${head} · ${tail}${pending}`
}
