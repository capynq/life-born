import { LIFE_CAUSE } from '../systems/life'
import type { PlanetClass, PlanetSpec, PlanetState, StarLight } from '../systems/types'
import { type CardIcon, RUNG_ICON } from './cardIcons'
import { ladderWord } from './cardLadder'
import { MINUS } from './describeFormat'
import { lifeLossText, type LifeLoss } from './describeLife'
import { formatYearsShort, yearsOf } from './timeScale'

/* The World tab's pictures as plain facts (LB-124 card), built from what the page already holds: the world's orbit against its star's habitable zone, its warmth, its water, air and ice as its class reads them, and its life ladder from the sim's life row plus the setbacks heard this session. The sim does not ship the time banked toward the next rung, so there is no progress bar. */

export interface WorldLife {
  mode: number
  rung: number
  since: number
  endedAt: number
  cause?: number
}

export interface WorldFall extends LifeLoss {
  from: number
  to: number
}

export interface WorldInput {
  planet: PlanetSpec
  state: PlanetState
  light: Pick<StarLight, 'hzInnerAU' | 'hzOuterAU' | 'frostAU'>
  /* The host's colour tone, 0 (red) to 1 (blue-white), as starTone. */
  tone: number
  life?: WorldLife
  loss?: LifeLoss
  fall?: WorldFall
  /* A people lives here: the ladder and its mark speak of the wild life. */
  peopled?: boolean
  epochNow: number
  gameNow: number
}

export interface BandFacts {
  inner: number
  outer: number
  frost: number
  at: number
  tone: number
  cls: PlanetClass
  tip: string
}

export interface TempFacts {
  at: number
  k: number
  tip: string
}

export interface ElemFact {
  icon: CardIcon
  on: boolean
  tip: string
}

export interface LadderStep {
  rung: number
  icon: CardIcon
  state: 'off' | 'on' | 'now'
  tip: string
}

export interface LadderFacts {
  steps: LadderStep[]
  ice: boolean
  mark: { icon: CardIcon; tip: string } | null
  tip: string
}

export interface WorldPicture {
  band: BandFacts
  temp: TempFacts
  elems: ElemFact[]
  ladder: LadderFacts | null
}

const SURFACE_LADDER = [1, 2, 3, 4, 5, 6, 7]
const ICE_LADDER = [1, 4, 5, 7]
const UNDER_ICE = 2
const FREEZE_K = 273.15
const BOIL_K = 373.15
const TEMP_LO_K = 30
const TEMP_HI_K = 2000
const GAS: ReadonlySet<PlanetClass> = new Set(['gas-giant', 'ice-giant', 'hot-jupiter', 'sub-neptune'])
const WATER: ReadonlySet<PlanetClass> = new Set(['ocean', 'temperate', 'icy-ocean'])
const ICY: ReadonlySet<PlanetClass> = new Set(['frozen', 'icy-ocean', 'ice-giant'])

export const RUNG_TIP: Readonly<Record<number, string>> = {
  1: 'Microbes: the first simple cells',
  2: 'Sun-eating microbes: life feeds on starlight',
  3: 'Oxygen skies: that life fills the air with oxygen',
  4: 'Complex cells: bigger cells with a core',
  5: 'Many-celled life: plants and animals in the sea',
  6: 'Life on land: forests and animals spread ashore',
  7: 'Minds: a people who think, talk and build',
}

const CAUSE_ICON: Readonly<Record<number, CardIcon>> = {
  [LIFE_CAUSE.star]: 'star',
  [LIFE_CAUSE.impact]: 'impact',
  [LIFE_CAUSE.merger]: 'merger',
  [LIFE_CAUSE.hand]: 'hand',
  [LIFE_CAUSE.peopleEnded]: 'ruins',
}

function spot(a: number, lo: number, hi: number): number {
  return Math.min(1, Math.max(0, Math.log(a / lo) / Math.log(hi / lo)))
}

function celsius(k: number): string {
  const c = Math.round(k - FREEZE_K)
  return c < 0 ? `${MINUS}${-c}` : String(c)
}

function bandOf(input: WorldInput): BandFacts {
  const { light, state } = input
  const a = Math.max(1e-3, state.aAU)
  const lo = Math.min(light.hzInnerAU * 0.3, a * 0.8)
  const hi = Math.max(light.frostAU * 1.6, light.hzOuterAU * 2, a * 1.25)
  const where = state.inHabitableZone ? 'inside the habitable zone, where water can stay liquid' : a < light.hzInnerAU ? 'closer than the habitable zone: too hot for seas' : 'beyond the habitable zone: too cold for seas'
  return { inner: spot(light.hzInnerAU, lo, hi), outer: spot(light.hzOuterAU, lo, hi), frost: spot(light.frostAU, lo, hi), at: spot(a, lo, hi), tone: input.tone, cls: state.cls, tip: `Its orbit: ${where}. Green is the habitable zone; it moves out as the star brightens` }
}

function tempOf(state: PlanetState): TempFacts {
  const k = state.tempK
  const at = tempSpot(k)
  const feel = k < FREEZE_K ? 'below freezing' : k > BOIL_K ? 'above boiling' : 'water stays liquid'
  return { at, k, tip: `Warmth ${Math.round(k)} K (${celsius(k)} °C): ${feel}. The blue mark is freezing, the red mark boiling` }
}

export function tempSpot(k: number): number {
  return Math.min(1, Math.max(0, Math.log(Math.max(k, TEMP_LO_K) / TEMP_LO_K) / Math.log(TEMP_HI_K / TEMP_LO_K)))
}

function elemsOf(planet: PlanetSpec, state: PlanetState): ElemFact[] {
  const cls = state.cls
  const gas = GAS.has(cls)
  const cold = state.tempK < FREEZE_K
  const water = WATER.has(cls)
  const ice = ICY.has(cls) || (WATER.has(cls) && cold) || (!gas && planet.composition === 'icy')
  const air = gas || (planet.bare !== true && cls !== 'barren')
  return [
    { icon: 'water', on: water, tip: water ? (cls === 'icy-ocean' ? 'Water: an ocean under the ice' : cold ? 'Water: seas, partly frozen over' : 'Water: liquid seas') : planet.wet && !gas ? 'Water: none liquid now' : 'Water: none' },
    { icon: 'air', on: air, tip: gas ? 'Air: all gas, no surface' : air ? 'Air: it keeps an atmosphere' : planet.bare === true ? 'Air: torn away by impacts' : 'Air: too small to hold one' },
    { icon: 'ice', on: ice, tip: ice ? 'Ice: frozen water on or under the surface' : 'Ice: none' },
  ]
}

function markOf(input: WorldInput, alive: boolean, name: string): LadderFacts['mark'] {
  const { life, loss, fall } = input
  if (!alive && loss !== undefined) {
    return { icon: CAUSE_ICON[loss.cause] ?? 'star', tip: `${name} ended ${formatYearsShort(yearsOf(input.gameNow - loss.time))} ago: ${lifeLossText(loss.cause).toLowerCase()}` }
  }
  if (alive && fall !== undefined) {
    return { icon: CAUSE_ICON[fall.cause] ?? 'star', tip: `Set back ${formatYearsShort(yearsOf(input.gameNow - fall.time))} ago by ${lifeLossText(fall.cause).toLowerCase()}, then climbed again` }
  }
  if (life !== undefined && life.endedAt >= 0 && life.cause !== undefined && life.cause !== LIFE_CAUSE.none) {
    return { icon: CAUSE_ICON[life.cause] ?? 'star', tip: alive ? `${name} started over after ${lifeLossText(life.cause).toLowerCase()}` : `Its last habitable spell ended: ${lifeLossText(life.cause).toLowerCase()}` }
  }
  return null
}

function ladderOf(input: WorldInput): LadderFacts | null {
  const { life, loss } = input
  if (life === undefined && loss === undefined) {
    return null
  }
  const ice = life?.mode === UNDER_ICE
  const rungs = ice ? ICE_LADDER : SURFACE_LADDER
  const rung = life?.rung ?? 0
  const steps = rungs.map((r): LadderStep => ({ rung: r, icon: RUNG_ICON[r], state: r < rung ? 'on' : r === rung ? 'now' : 'off', tip: RUNG_TIP[r] + ladderWord(r < rung ? 'on' : r === rung ? 'now' : 'off') }))
  const at = rungs.indexOf(rung) + 1
  const where = ice ? 'under the ice, a shorter ladder of four steps' : 'on the surface, seven steps'
  const name = input.peopled === true && rung < SURFACE_LADDER[SURFACE_LADDER.length - 1] ? 'Wild life' : 'Life'
  const tip = rung > 0 ? `${name}: step ${at} of ${rungs.length}, ${where}` : life !== undefined && life.mode !== 0 ? `${name}: none yet; it can start here (${where})` : `${name}: not possible here now`
  return { steps, ice, mark: markOf(input, rung > 0, name), tip }
}

export function worldPicture(input: WorldInput): WorldPicture {
  return { band: bandOf(input), temp: tempOf(input.state), elems: elemsOf(input.planet, input.state), ladder: ladderOf(input) }
}
