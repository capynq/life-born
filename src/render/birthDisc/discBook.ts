import { hash32 } from '../../sim/rng'
import { drawnOrbitRadius, formsAt, FORMATION_MAX, hostsSystem, slotStatus, systemOfStar, type MoonSpec, type PlanetSpec, type SystemSpec } from '../../systems'
import { cappedSpec } from '../../systems/ceiling'
import { bornWithDisc, discLastsS, discReachAU } from '../../systems/birthDisc'
import { DISC_LASTS_WIDE_S } from '../../systems/birthDisc.constants'
import { hostCeiling, hostCut, hostForming, hostMask, type HostColumns } from '../../systems/lost'
import { pairAt, pairKeepsPlanet } from '../../systems/pairDisplay'
import { dropPlane, setPlane, type MoonPlane } from '../moonPlane'
import type { BodyView } from '../view'
import { DISC_FLAT, DISC_GREAT, DISC_LEAN, DISC_RATIO, DISC_RATIO_AT, DISC_RATIO_JOIN, DISC_RATIO_LEAST, DISC_ROOM, DISC_ROOM_SHARED, MOON_FROM_GAP, MOONS_OPEN_UNTIL, STAGE_STEPS } from './disc.constants'
import { stageOf, type DiscStage } from './discStage'

/* A disc as the page holds it: who wears it, how old it is and what never changes about it. */
export interface BirthDisc {
  seed: number
  /* The share of its life that is over; past 1 only the moons' paths are still opening. */
  part: number
  step: number
  stage: DiscStage
  /* How far it reaches in the giant's drawn radii, and the most the neighbours and the star leave it, in world units. */
  ratio: number
  /* How great it is, from 0 for an ordinary disc to 1. */
  great: number
  /* The same in truth, in AU. */
  reach: number
  room: number
  flat: number
  lean: number
  /* The giant's whole system. */
  system: SystemSpec
  moons: readonly MoonSpec[]
  planes: MoonPlane[]
}

export type DiscWay = Pick<BirthDisc, 'seed' | 'flat' | 'lean'>
export type DiscSize = Pick<BirthDisc, 'ratio' | 'great'>

type Young = Pick<PlanetSpec, 'm0'>

/* A giant of a system: the moment after its star's birth it appears, the star's mass its disc was last measured for, with how far that reaches and how long it lasts, and the pair it was last asked about, with whether that keeps it. */
interface Giant {
  planet: PlanetSpec
  from: number
  mass: number
  reach: number
  lasts: number
  pairId: number
  kept: boolean
}

const UNIT = 1 / 4294967296
const discs = new Map<number, BirthDisc & { seen: number }>()
/* By the id of their system, with the ceiling its giants were read under. */
const giants = new Map<number, { ceiling: number; list: readonly Giant[] }>()
const GIANTS_MOST = 512
const LAST_AGE_S = MOONS_OPEN_UNTIL * DISC_LASTS_WIDE_S + FORMATION_MAX
let pass = 0
let seedNow = Number.NaN

const between = ([from, to]: readonly [number, number], share: number): number => from + (to - from) * share

/* The way a disc lies, by whose it is. */
export function discWay(seed: number): DiscWay {
  const lean = between(DISC_LEAN, hash32(seed, 2) * UNIT)
  return { seed, flat: between(DISC_FLAT, hash32(seed, 1) * UNIT), lean: (hash32(seed, 3) & 1) === 0 ? lean : -lean }
}

export function discSeed(planet: Young): number {
  return hash32(Math.floor(planet.m0 * 1e8), 0x64697363) >>> 0
}

/* How a disc that reaches `reachAU` is drawn. */
export function discSize(reachAU: number): DiscSize {
  const plain = Math.max(DISC_RATIO_LEAST, DISC_RATIO[0] + DISC_RATIO[1] * Math.log10(reachAU / DISC_RATIO_AT))
  const past = (plain - DISC_RATIO_JOIN) / DISC_RATIO[1]
  const great = past > 0 ? 1 - Math.exp(-past / DISC_GREAT[1]) : 0
  return { ratio: Math.min(DISC_RATIO_JOIN, plain) + DISC_GREAT[0] * great, great }
}

/* How far a giant's disc may reach on the map: its share of the way to every other world's path, whether that world is there or not, and to its star. */
function roomOf({ planets }: Pick<SystemSpec, 'planets'>, giant: PlanetSpec): number {
  const own = drawnOrbitRadius(giant.x)
  let room = drawnOrbitRadius(giant.x * (1 - giant.e)) * DISC_ROOM
  for (const other of planets) {
    if (other.index !== giant.index) {
      room = Math.min(room, Math.abs(drawnOrbitRadius(other.x) - own) * (bornWithDisc(other) ? DISC_ROOM_SHARED : DISC_ROOM))
    }
  }
  return room
}

function giantsOf(worldSeed: number, sysId: number, ceiling: number): readonly Giant[] {
  let held = giants.get(sysId)
  if (held === undefined || held.ceiling !== ceiling) {
    if (giants.size >= GIANTS_MOST) {
      giants.clear()
    }
    held = { ceiling, list: cappedSpec(systemOfStar(worldSeed, sysId), ceiling).planets.filter(bornWithDisc).map((planet) => ({ planet, from: formsAt(worldSeed, sysId, planet), mass: Number.NaN, reach: 0, lasts: 0, pairId: -1, kept: true })) }
    giants.set(sysId, held)
  }
  return held.list
}

/* The disc of a giant that lays no moon's path yet. */
export function bareDisc(system: SystemSpec, planet: PlanetSpec): BirthDisc {
  return { ...discWay(discSeed(planet)), part: 0, step: -1, stage: stageOf(0), ratio: 0, great: 0, reach: 0, room: roomOf(system, planet), system, moons: planet.moons, planes: [] }
}

function newDisc(system: SystemSpec, planet: PlanetSpec): BirthDisc & { seen: number } {
  const planes = planet.moons.map((): MoonPlane => ({ cos: 1, sin: 0, flat: 1, shown: false, path: 0 }))
  planet.moons.forEach((moon, k) => setPlane(moon, planes[k]))
  return { ...bareDisc(system, planet), planes, seen: 0 }
}

/* Lays every moon's path on the disc's plane, or on its way back to the map's circles once the disc is gone; its line shows as far as the disc does not. */
export function layPlanes(disc: BirthDisc, flat: number, lean: number, alpha = 1): void {
  const { open } = disc.stage
  const c = Math.cos(lean * (1 - open))
  const s = Math.sin(lean * (1 - open))
  for (const plane of disc.planes) {
    plane.cos = c
    plane.sin = s
    plane.flat = flat + (1 - flat) * open
    plane.path = Math.max(open, 1 - alpha)
  }
}

/* Reads off the frame which giants are young enough for a disc and how far through its life each is, once a drawn frame, before anything asks. */
export function fillDiscs(view: BodyView, time: number | undefined, worldSeed: number): void {
  if (worldSeed !== seedNow) {
    seedNow = worldSeed
    giants.clear()
  }
  pass++
  if (time !== undefined && view.sysBornAt !== undefined && view.sysId !== undefined) {
    for (let i = 0; i < view.count; i++) {
      const age = view.sysBornAt[i] >= 0 ? time - view.sysBornAt[i] : (view.age?.[i] ?? Infinity)
      if (age <= LAST_AGE_S && hostsSystem(view.kind[i], view.sysId[i])) {
        noteHost(view, i, worldSeed, age)
      }
    }
  }
  for (const [m0, disc] of discs) {
    if (disc.seen !== pass) {
      disc.moons.forEach(dropPlane)
      discs.delete(m0)
    }
  }
}

/* Whether the giant ever formed and its host still holds it: the test the map's own worlds pass. */
function isThere(view: BodyView, i: number, worldSeed: number, giant: Giant): boolean {
  const columns = view as HostColumns
  if (slotStatus(giant.planet, hostMask(columns, i), hostCut(columns, i), hostForming(columns, i)) !== null) {
    return false
  }
  if (!((view.pairStage?.[i] ?? 0) > 0)) {
    return true
  }
  const id = view.id?.[i] ?? i
  if (giant.pairId !== id) {
    const pair = pairAt(worldSeed, view, i, id)
    giant.pairId = id
    giant.kept = pair === null || pairKeepsPlanet(pair, giant.planet)
  }
  return giant.kept
}

function noteHost(view: BodyView, i: number, worldSeed: number, age: number): void {
  const own = view.sysId?.[i] ?? -1
  const sysId = own >= 0 ? own : (view.id?.[i] ?? i)
  const mass = view.mass?.[i] ?? 0
  const ceiling = hostCeiling(view as HostColumns, i)
  for (const giant of giantsOf(worldSeed, sysId, ceiling)) {
    const { planet, from } = giant
    if (age < from || age - from > MOONS_OPEN_UNTIL * DISC_LASTS_WIDE_S || !isThere(view, i, worldSeed, giant)) {
      continue
    }
    if (mass !== giant.mass) {
      giant.mass = mass
      giant.reach = discReachAU(planet, mass)
      giant.lasts = discLastsS(giant.reach)
    }
    const part = (age - from) / giant.lasts
    if (part > MOONS_OPEN_UNTIL) {
      continue
    }
    let disc = discs.get(planet.m0)
    if (disc === undefined) {
      disc = newDisc(cappedSpec(systemOfStar(worldSeed, sysId), ceiling), planet)
      discs.set(planet.m0, disc)
    }
    disc.seen = pass
    if (giant.reach !== disc.reach) {
      Object.assign(disc, discSize(giant.reach), { reach: giant.reach })
    }
    ageDisc(disc, part)
  }
}

/* Takes a disc on to this share of its life; whether it looks different there. */
export function ageTo(disc: BirthDisc, part: number): boolean {
  const step = Math.floor(part * STAGE_STEPS)
  disc.part = part
  if (step === disc.step) {
    return false
  }
  disc.step = step
  disc.stage = stageOf(step / STAGE_STEPS)
  return true
}

function ageDisc(disc: BirthDisc, part: number): void {
  if (ageTo(disc, part)) {
    layPlanes(disc, disc.flat, disc.lean)
    for (const plane of disc.planes) {
      plane.shown = disc.stage.gaps > MOON_FROM_GAP
    }
  }
}

/* The birth disc of a giant as of the last frame drawn. */
export function discOf(planet: Young): BirthDisc | null {
  return discs.size === 0 ? null : (discs.get(planet.m0) ?? null)
}

/* How much of a world's lasting ring is out of its birth disc: all of it without one. */
export function ringOut(planet: Young): number {
  return discOf(planet)?.stage.ring ?? 1
}

/* Whether anything of it is still to be seen. */
export function discStands(disc: BirthDisc | null): disc is BirthDisc {
  return disc !== null && disc.part < 1
}
