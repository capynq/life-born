import { Flag, Kind } from '../sim/bodies'
import type { LiveGalaxy } from '../galaxies/measure'
import type { CentralHoleFacts, FullRule } from '../galaxies/centralHole'
import { isHabitable } from '../render/planetOverlay'
import { GAME_MASS_PER_SUN } from '../systems/star'
import { STELLAR } from '../config'
import type { MoonSpec, PlanetClass, PlanetSpec, PlanetState, StarLight, SystemSpec } from '../systems/types'
import type { MoonKind } from '../surface/moons'
import { AU_PER_X } from '../systems/constants'
import type { PairDisplay } from '../systems/pairDisplay'
import type { PairStageLabel } from '../systems/binary'
import { ageAt, formatOrbit, formatYears, formatYearsShort, keplerYears, starLifetimeYears, yearsOf, type CosmicClock } from './timeScale'
import type { ChronicleEntry, ChronicleView } from '../galaxies/chronicle'
import { say } from './messages'

const KIND_NAMES: ReadonlyMap<number, string> = new Map<number, string>([
  [Kind.Dust, 'GAS CLOUD'],
  [Kind.Planet, 'PLANET'],
  [Kind.Star, 'STAR'],
  [Kind.BlackHole, 'BLACK HOLE'],
  [Kind.Comet, 'COMET'],
  [Kind.DarkMatter, 'DARK MATTER'],
  [Kind.Probe, 'PROBE'],
  [Kind.WhiteDwarf, 'WHITE DWARF'],
  [Kind.NeutronStar, 'PULSAR'],
  [Kind.Halo, 'HALO'],
])

const SECONDS_PER_MINUTE = 60
const SECONDS_PER_HOUR = 3600
const FIRST_PLANET_CODE = 'b'.charCodeAt(0)
const TINY_MAGNITUDE = 0.01

export const NO_LONGER_IN_VIEW = 'No longer in view'

export function endedStatusText(ending: string | undefined): string {
  return ending ?? NO_LONGER_IN_VIEW
}

export interface CardNaming {
  name: string
  tag: string
  generated: string
  editable: boolean
  beneath?: string
  adopted?: boolean
}

export interface CardLines {
  title: string
  kind?: string
  mass: string
  age: string
  stage?: string
  life?: string
  remnant?: string
  naming?: CardNaming
  notes?: string[]
}

const SWALLOWED_LISTED = 2
const SWALLOWED_ALL = 3

export function swallowedNote(names: readonly string[], count: number): string | undefined {
  if (count <= 0 || names.length === 0) {
    return undefined
  }
  if (count <= SWALLOWED_ALL) {
    return `Swallowed ${joinNames(names.slice(-count))}`
  }
  const listed = names.slice(-SWALLOWED_LISTED)
  return `Swallowed ${listed.join(', ')} and ${count - listed.length} more`
}

function joinNames(names: readonly string[]): string {
  if (names.length <= 1) {
    return names.join('')
  }
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
}

export function runawayNote(from: string | undefined): string | undefined {
  if (from === undefined) {
    return undefined
  }
  return from === '' ? 'Runaway' : `Runaway from ${from}`
}

export function namedHoverText(naming: Pick<CardNaming, 'name' | 'tag'>, kindText: string): string {
  return `${naming.name} · ${kindText} · ${naming.tag}`
}

export function planetLetter(index: number): string {
  return String.fromCharCode(FIRST_PLANET_CODE + index)
}

export function isGiant(kind: number, flags: number): boolean {
  return kind === Kind.Star && (flags & Flag.Giant) !== 0
}

export function kindName(kind: number, flags = 0): string {
  if (isGiant(kind, flags)) {
    return 'RED GIANT'
  }
  return KIND_NAMES.get(kind) ?? 'BODY'
}

export function describe(kind: number, mass: number, flags = 0): string {
  return `${kindName(kind, flags)} · ${mass.toFixed(1)}`
}

export function speedLabel(speed: number, paused: boolean): string {
  if (paused) {
    return 'PAUSED'
  }
  return `${Math.round(speed * 100) / 100}x`
}

export function stageOf(kind: number, flags = 0): string | undefined {
  if (isGiant(kind, flags)) {
    return 'red giant'
  }
  switch (kind) {
    case Kind.Star:
      return 'main sequence'
    case Kind.WhiteDwarf:
      return 'white dwarf'
    case Kind.NeutronStar:
      return 'pulsar'
    case Kind.BlackHole:
      return 'black hole'
  }
  return undefined
}

export function formatAge(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds))
  if (total >= SECONDS_PER_HOUR) {
    const hours = Math.floor(total / SECONDS_PER_HOUR)
    const minutes = Math.floor((total % SECONDS_PER_HOUR) / SECONDS_PER_MINUTE)
    const secs = total % SECONDS_PER_MINUTE
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
  }
  const minutes = Math.floor(total / SECONDS_PER_MINUTE)
  const secs = total % SECONDS_PER_MINUTE
  return `${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
}

export function formatCount(value: number): string {
  return String(Math.round(value)).replace(/\B(?=(\d{3})+(?!\d))/g, ',')
}

export function formatMagnitude(value: number): string {
  if (value < TINY_MAGNITUDE) {
    return `<${TINY_MAGNITUDE.toFixed(2)}`
  }
  if (value < 1) {
    return value.toFixed(2)
  }
  if (value < 10) {
    return value.toFixed(1)
  }
  return String(Math.round(value))
}

const NEARLY_SPENT_YEARS = 1

export function lifeLabel(life: number, gameMass: number): string {
  const leftYears = Math.min(1, Math.max(0, 1 - life)) * starLifetimeYears(gameMass)
  if (leftYears < NEARLY_SPENT_YEARS) {
    return 'NEARLY SPENT'
  }
  return `ABOUT ${formatYears(leftYears)} LEFT`
}

const PAIR_STAGE_NOTE: Partial<Record<PairStageLabel, string>> = {
  commonEnvelope: 'common envelope',
  wdStar: 'white dwarf and star',
  accreting: 'feeding a white dwarf',
}

function sunsOf(gameMass: number): string {
  return formatMagnitude(gameMass / GAME_MASS_PER_SUN)
}

const PROGENITOR_KINDS: ReadonlySet<number> = new Set<number>([Kind.WhiteDwarf, Kind.NeutronStar])

export function solarMassText(kind: number, gameMass: number): string {
  if (PROGENITOR_KINDS.has(kind)) {
    return `from a ${sunsOf(gameMass)} M☉ star`
  }
  return `${sunsOf(gameMass)} M☉`
}

function massLine(kind: number, mass: number): string {
  if (PROGENITOR_KINDS.has(kind)) {
    return `MASS ${solarMassText(kind, mass)}`
  }
  return SOLAR_MASS_KINDS.has(kind) ? `MASS ${sunsOf(mass)} M☉` : `MASS ${formatMagnitude(mass)}`
}

export function pairCardLine(pair: PairDisplay): string {
  const note = PAIR_STAGE_NOTE[pair.stage]
  const orbit = pair.regime === 'close' ? 'planets orbit both' : 'planets orbit A'
  const parts = [`Binary · A ${sunsOf(pair.mA)} M☉ + B ${sunsOf(pair.mB)} M☉`]
  if (note !== undefined) {
    parts.push(note)
  }
  parts.push(`${formatMagnitude(pair.a0 * AU_PER_X)} AU`, orbit)
  return parts.join(' · ')
}

const SOLAR_MASS_KINDS: ReadonlySet<number> = new Set<number>([Kind.Star, Kind.BlackHole, Kind.WhiteDwarf, Kind.NeutronStar])

function noteOf(kind: number, flags: number): string | undefined {
  if (isGiant(kind, flags)) {
    return 'an old star, swollen and cooling'
  }
  switch (kind) {
    case Kind.Dust:
      return 'the raw material of stars'
    case Kind.WhiteDwarf:
      return 'the core a dead star leaves behind'
    case Kind.NeutronStar:
      return 'a spinning dead star sweeping a beam'
    case Kind.BlackHole:
      return 'gravity so strong that light cannot leave'
  }
  return undefined
}

export function cardLines(kind: number, mass: number, flags = 0, age = 0, life = 0, naming?: CardNaming): CardLines {
  const isStar = kind === Kind.Star
  const lines: CardLines = {
    title: naming === undefined ? kindName(kind, flags) : naming.name,
    mass: massLine(kind, mass),
    age: `AGE ${formatYears(yearsOf(age))}`,
  }
  const stage = stageOf(kind, flags)
  if (stage !== undefined) {
    lines.stage = `STAGE ${stage}`
  }
  if (naming !== undefined) {
    lines.naming = naming
    if (naming.beneath === undefined) {
      lines.kind = kindName(kind, flags)
    }
  }
  if (isStar) {
    lines.life = lifeLabel(isGiant(kind, flags) ? Math.max(life, STELLAR.giantFrom) : life, mass)
  }
  const note = noteOf(kind, flags)
  if (note !== undefined) {
    lines.remnant = note
  }
  return lines
}

export function rogueCardLines(mass: number, age: number, origin: string, rogueIdx: number, cause: string): CardLines {
  const lines = cardLines(Kind.Planet, mass, Flag.Rogue, age)
  return {
    ...lines,
    title: `Rogue planet — ${origin} ${planetLetter(rogueIdx)}`,
    kind: `FROM ${origin} · ${cause}`,
    remnant: 'drifting, frozen',
  }
}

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
}

const JUPITER_IN_EARTHS = 318
const JUPITER_LABEL_FROM_EARTHS = 100
const LIQUID_WATER_MAX_K = 373.15
const KELVIN_TO_CELSIUS = 273.15
const COLD_CLASS_LABEL: Partial<Record<PlanetClass, string>> = {
  temperate: 'COLD WORLD · WATER POSSIBLE',
  ocean: 'COLD OCEAN WORLD · WATER MAYBE ICE',
}
const IN_ZONE_SHORTFALL: Partial<Record<PlanetClass, string>> = {
  desert: 'TOO DRY',
  barren: 'TOO DRY',
  lava: 'TOO HOT',
  greenhouse: 'TOO HOT',
}

export function planetClassLabel(cls: PlanetClass, tempK: number): string {
  const cold = COLD_CLASS_LABEL[cls]
  return cold !== undefined && tempK < KELVIN_TO_CELSIUS ? cold : PLANET_CLASS_LABEL[cls]
}

export interface PlanetCardLines {
  title: string
  cls: string
  mass: string
  radius: string
  orbit: string
  year: string
  temp: string
  zone: string
  moons: string
  host: string
}

export interface MoonCardLines {
  title: string
  type: string
  parent: string
  size: string
  period: string
}

const MOON_TYPE_LABEL: Record<MoonKind, string> = {
  barren: 'BARREN MOON',
  icy: 'ICY MOON',
  volcanic: 'VOLCANIC MOON',
}

export function moonCardLines(moon: MoonSpec, parentName: string, parentYears: number, parentPeriod: number, kind: MoonKind): MoonCardLines {
  return {
    title: moon.name,
    type: `TYPE ${MOON_TYPE_LABEL[kind]}`,
    parent: `ORBITS ${parentName}`,
    size: `RADIUS ${moon.radiusEarth.toFixed(2)} EARTH`,
    period: `PERIOD ${formatOrbit((moon.period * parentYears) / parentPeriod)}`,
  }
}

function massLabel(massEarth: number): string {
  if (massEarth >= JUPITER_LABEL_FROM_EARTHS) {
    return `MASS ${Math.round(massEarth)} EARTH · ${(massEarth / JUPITER_IN_EARTHS).toFixed(2)} JUPITER`
  }
  return `MASS ${massEarth.toFixed(1)} EARTH`
}

function zoneLabel(st: PlanetState, light?: Pick<StarLight, 'hzInnerAU'>): string {
  if (st.inHabitableZone) {
    return isHabitable(st) ? 'IN HABITABLE ZONE' : `IN ZONE · ${IN_ZONE_SHORTFALL[st.cls] ?? 'TOO COLD'}`
  }
  const tooHot = light !== undefined ? st.aAU < light.hzInnerAU : st.tempK > LIQUID_WATER_MAX_K
  return tooHot ? 'OUTSIDE HABITABLE ZONE · too hot' : 'OUTSIDE HABITABLE ZONE · too cold'
}

export function planetCardLines(
  p: PlanetSpec,
  st: PlanetState,
  hostName: string,
  light?: Pick<StarLight, 'hzInnerAU'>,
  starGameMass: number = GAME_MASS_PER_SUN,
): PlanetCardLines {
  return {
    title: p.name,
    cls: planetClassLabel(st.cls, st.tempK),
    mass: massLabel(p.massEarth),
    radius: `RADIUS ${p.radiusEarth.toFixed(2)} EARTH`,
    orbit: `ORBIT ${st.aAU.toFixed(2)} AU`,
    year: `YEAR ${formatOrbit(keplerYears(st.aAU, starGameMass))}`,
    temp: `TEMP ${Math.round(st.tempK)} K (${Math.round(st.tempK - KELVIN_TO_CELSIUS)} °C)`,
    zone: zoneLabel(st, light),
    moons: `MOONS ${p.moons.length}`,
    host: `ORBITS ${hostName}`,
  }
}

export function systemSummary(spec: SystemSpec, states: readonly PlanetState[]): string {
  const total = spec.planets.length
  if (total === 0) {
    return 'NO PLANETS'
  }
  const left = states.length
  const head = left === total ? `PLANETS ${total}` : `PLANETS ${left} LEFT OF ${total}`
  if (left === 0) {
    return `${head} · ALL LOST`
  }
  const habitable = states.filter((st) => isHabitable(st)).length
  if (habitable > 0) {
    return `${head} · ${habitable} HABITABLE`
  }
  const inZone = states.filter((st) => st.inHabitableZone).length
  const tail = inZone === 0 ? 'NONE HABITABLE' : `${inZone} IN THE ZONE, NONE HABITABLE`
  return `${head} · ${tail}`
}

export const SPARK_W = 64
export const SPARK_H = 12
export const HISTORY_ROWS = 6

export interface GalaxyHistoryRow {
  age: number
  time: string
  text: string
}

export interface GalaxyHistory {
  since?: string
  sinceAge?: number
  points: readonly { t: number; v: number }[]
  rows: readonly GalaxyHistoryRow[]
}

export interface SparkColumn {
  x: number
  y: number
  h: number
}

export interface GalaxyCardLines {
  title: string
  type: string
  members: string
  mass: string
  planets: string
  habitable: string
  age: string
  dark?: string
  hole?: string
  halo?: string
  history?: GalaxyHistory
}

export interface HaloFacts {
  mass: number
  stellarMass: number
}

const FULL_NOTE: Record<FullRule, string> = {
  vent: 'at its feeding limit, winds push gas out',
  decline: 'at its feeding limit, refusing more gas',
}

const MORPH_GLOSS: Partial<Record<string, string>> = {
  DISC: 'spinning, still making stars',
  SPIRAL: 'spinning, with arms',
  ELLIPTICAL: 'grew by mergers',
  IRREGULAR: 'young or disturbed',
}

function countOf(value: number, word: string): string {
  return `${formatCount(value)} ${value === 1 ? word : `${word}S`}`
}

function sunsPhrase(gameMass: number): string {
  const suns = Math.round(gameMass / GAME_MASS_PER_SUN)
  return `${formatCount(suns)} ${suns === 1 ? 'SUN' : 'SUNS'}`
}

export function galaxyCardLines(
  identity: { name: string; tag: string },
  morph: string,
  live: Pick<LiveGalaxy, 'stars' | 'whiteDwarfs' | 'neutronStars' | 'blackHoles' | 'stellarMass' | 'planets' | 'habitable' | 'age'>,
  halo?: HaloFacts,
  hole?: CentralHoleFacts,
  outer?: number,
  history?: GalaxyHistory,
): GalaxyCardLines {
  const deadStars = live.whiteDwarfs + live.neutronStars
  const gloss = MORPH_GLOSS[morph.split(' ').pop() ?? '']
  const since = history?.since === undefined ? '' : ` · SINCE ${history.since}`
  const lines: GalaxyCardLines = {
    title: `${identity.name} · ${identity.tag}`,
    type: (gloss === undefined ? `TYPE ${morph}` : `TYPE ${morph} · ${gloss}`) + since,
    members: `${countOf(live.stars, 'STAR')} · ${countOf(deadStars, 'DEAD STAR')} · ${countOf(live.blackHoles, 'BLACK HOLE')}`,
    mass: `STARS WEIGH ABOUT ${sunsPhrase(live.stellarMass)}`,
    planets: `PLANETS ${formatCount(live.planets)}`,
    habitable: `HABITABLE WORLDS ${formatCount(live.habitable)}`,
    age: `AGE ${formatYears(yearsOf(live.age))}`,
  }
  if (halo !== undefined && halo.stellarMass > 0) {
    lines.dark = `DARK HALO ${(halo.mass / halo.stellarMass).toFixed(1)}× ITS STARS`
  }
  if (hole !== undefined && hole.stellarMass > 0) {
    const share = `SUPERMASSIVE BLACK HOLE · ${Math.round((100 * hole.mass) / hole.stellarMass)}% of its stars`
    lines.hole = hole.full === false ? share : `${share} · ${FULL_NOTE[hole.full]}`
  }
  if (outer !== undefined) {
    lines.halo = `${countOf(outer, 'STAR')} IN THE OUTER HALO`
  }
  if (history !== undefined) {
    lines.history = history
  }
  return lines
}

type CoreEntry = Extract<ChronicleEntry, { kind: 'core' }>
type BurstEntry = Extract<ChronicleEntry, { kind: 'burst' }>

function rowAt(at: number, clock: CosmicClock, text: string): GalaxyHistoryRow {
  const age = ageAt(at, clock)
  return { age, time: formatYearsShort(yearsOf(age)), text }
}

function ordinalOf(n: number): string {
  const tens = n % 100
  if (tens >= 11 && tens <= 13) {
    return `${n}th`
  }
  const suffix: Record<number, string> = { 1: 'st', 2: 'nd', 3: 'rd' }
  return `${n}${suffix[n % 10] ?? 'th'}`
}

function coreRow(newest: CoreEntry, cores: readonly CoreEntry[], clock: CosmicClock): GalaxyHistoryRow {
  if (cores.length === 1) {
    return rowAt(newest.time, clock, say('coreAwakens', newest.name).text)
  }
  const ago = formatYearsShort(yearsOf(clock.time - newest.time))
  return rowAt(newest.time, clock, `core awakened ${cores.length} times · last ${ago} ago`)
}

function burstRow(newest: BurstEntry, bursts: readonly BurstEntry[], clock: CosmicClock): GalaxyHistoryRow {
  if (bursts.length === 1) {
    return rowAt(newest.time, clock, say('galaxyBursts', newest.name).text)
  }
  const before = bursts[bursts.length - 2]
  const size = before.births > 0 && newest.births > 0 ? `${Number((newest.births / before.births).toPrecision(2))}× the last` : `${newest.births} new stars`
  return rowAt(newest.time, clock, `the ${ordinalOf(bursts.length)} burst, ${size}`)
}

function historyRows(timeline: readonly ChronicleEntry[], clock: CosmicClock): GalaxyHistoryRow[] {
  const cores = timeline.filter((e): e is CoreEntry => e.kind === 'core' && e.awake)
  const bursts = timeline.filter((e): e is BurstEntry => e.kind === 'burst')
  const rows: GalaxyHistoryRow[] = []
  let coreShown = false
  let burstShown = false
  for (let i = timeline.length - 1; i >= 0 && rows.length < HISTORY_ROWS; i--) {
    const e = timeline[i]
    if (e.kind === 'core') {
      if (e.awake && !coreShown) {
        coreShown = true
        rows.push(coreRow(e, cores, clock))
      }
    } else if (e.kind === 'burst') {
      if (!burstShown) {
        burstShown = true
        rows.push(burstRow(e, bursts, clock))
      }
    } else {
      rows.push(rowAt(e.time, clock, plainText(e)))
    }
  }
  return rows
}

function plainText(e: Exclude<ChronicleEntry, CoreEntry | BurstEntry>): string {
  switch (e.kind) {
    case 'born':
      return say('galaxyForms', e.name).text
    case 'type':
      return say('galaxyBecomes', e.name, e.to).text
    case 'merge':
      return say('galaxyMerging', e.name, e.absorbed).text
  }
}

export function galaxyHistory(view: ChronicleView, clock: CosmicClock): GalaxyHistory {
  const sinceAge = ageAt(view.typeSince, clock)
  const rows = historyRows(view.timeline, clock)
  return {
    since: formatYearsShort(yearsOf(sinceAge)),
    sinceAge,
    points: view.samples.map((s) => ({ t: s.t, v: s.stars })),
    rows,
  }
}

export function sparkColumns(points: readonly { t: number; v: number }[], width = SPARK_W, height = SPARK_H): SparkColumn[] {
  if (points.length === 0) {
    return []
  }
  const t0 = points[0].t
  const t1 = points[points.length - 1].t
  let lo = Number.POSITIVE_INFINITY
  let hi = Number.NEGATIVE_INFINITY
  for (const p of points) {
    lo = Math.min(lo, p.v)
    hi = Math.max(hi, p.v)
  }
  const columns: SparkColumn[] = []
  let k = 0
  for (let x = 0; x < width; x++) {
    const t = t1 > t0 ? t0 + (x / (width - 1)) * (t1 - t0) : t0
    while (k + 1 < points.length && points[k + 1].t <= t) {
      k++
    }
    const h = hi > lo ? Math.round(((points[k].v - lo) / (hi - lo)) * (height - 1)) + 1 : Math.ceil(height / 2)
    columns.push({ x, y: height - h, h })
  }
  return columns
}
