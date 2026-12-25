import { Flag, Kind } from '../../sim/bodies'
import { formsAt, systemOfStar, type PlanetSpec, type SystemSpec } from '../../systems'
import { cappedSpec } from '../../systems/ceiling'
import { bornWithDisc, discPart, discReachAU, dwarfDiscPart } from '../../systems/birthDisc'
import { hostCeiling, type HostColumns } from '../../systems/lost'
import { isBrownDwarf } from '../../systems/rareStars'
import { pairAt } from '../../systems/pairDisplay'
import type { CloseTarget } from '../closeup'
import type { BodyView } from '../view'
import { LONE_FROST, LONE_RATIO_LEAST, LONE_SOFT, LONE_TURN_S, STAGE_STEPS, TURN_STEPS } from './disc.constants'
import { ageTo, bareDisc, discSize, discWay, type BirthDisc, type DiscSize, type DiscWay } from './discBook'
import { over, stageOf, type DiscStage } from './discStage'
import { originBornAt, originMass, originRow, towardLost, towardOrigin } from './loneOrigin'
import { warmthAt } from './ownWarmth'

export interface LoneGiant {
  disc: BirthDisc
  planet: PlanetSpec
  sysId: number
}

/* The birth discs of those with no star (LB-144): a gas giant thrown out of its system while it still wore one, and a brown dwarf alone in the dark. Their own warmth is all that lights them, once a giant has left the light of its star behind. */
export interface LoneDisc extends DiscSize {
  way: DiscWay
  part: number
  step: number
  /* Its age as the light of a star shows it, and as its own warmth does. */
  stage: DiscStage
  glow: DiscStage
  /* How much of its birth's warmth a giant still shows, 0 for a dwarf, which has a face of its own. */
  warmth: number
  /* The disc a giant had round its star, which it takes along with the gaps of its moons; null for a dwarf. */
  giant: LoneGiant | null
  /* How far it has turned from its star's light, which came from `light`, to its own. */
  turned: number
  light: { x: number; y: number }
  /* A number that changes when it looks different. */
  look: number
}

interface Held extends LoneDisc {
  seen: number
}

/* A lost giant in the system it left, the moment it formed, null where that is not known: then it wears no disc, and the mass of its star as it left. */
interface Lost {
  system: SystemSpec
  planet: PlanetSpec
  sysId: number
  from: number | null
  host: number
  seen: number
}

const discs = new Map<number, Held>()
const lost = new Map<number, Lost>()
let pass = 0
let seedNow = Number.NaN

function lostAt(view: BodyView, i: number, id: number, worldSeed: number): Lost | null {
  let held = lost.get(id)
  if (held === undefined) {
    const sysId = view.sysId?.[i] ?? -1
    const slot = view.rogueIdx?.[i] ?? -1
    const system = cappedSpec(systemOfStar(worldSeed, sysId), hostCeiling(view as HostColumns, i))
    const planet = system.planets.find(({ index }) => index === slot)
    if (planet === undefined) {
      return null
    }
    const young = bornWithDisc(planet)
    const row = young ? originRow(view, sysId) : -1
    const born = young ? originBornAt(view, i, row) : null
    held = { system, planet, sysId, from: born === null ? null : born + formsAt(worldSeed, sysId, planet), host: originMass(view, i, row), seen: pass }
    lost.set(id, held)
  }
  held.seen = pass
  return held
}

/* A giant's disc is as wide as it was round its star, and lasts as long. */
function newGiant({ system, planet, sysId, host }: Lost): LoneGiant {
  const disc = bareDisc(system, planet)
  const reach = discReachAU(planet, host)
  Object.assign(disc, discSize(reach), { reach })
  return { disc, planet, sysId }
}

function hold(id: number, way: DiscWay, giant: LoneDisc['giant']): Held {
  const { ratio, great } = giant?.disc ?? { ratio: LONE_RATIO_LEAST, great: 0 }
  const disc: Held = { way, ratio, great, part: 0, step: -1, stage: stageOf(0), glow: stageOf(0), warmth: 0, giant, turned: 1, light: { x: 0, y: 0 }, look: 0, seen: pass }
  discs.set(id, disc)
  return disc
}

function age(disc: Held, part: number, turned: number): void {
  const step = Math.floor(part * STAGE_STEPS)
  disc.seen = pass
  disc.part = part
  if (step !== disc.step) {
    disc.step = step
    disc.stage = stageOf(step / STAGE_STEPS)
    disc.glow = { ...disc.stage, frost: LONE_FROST, ...(disc.giant === null ? { fade: LONE_SOFT } : {}) }
    disc.warmth = disc.giant === null ? 0 : warmthAt(part)
  }
  if (disc.giant !== null) {
    ageTo(disc.giant.disc, part)
  }
  disc.turned = Math.round(turned * TURN_STEPS) / TURN_STEPS
  disc.look = (step + disc.turned) * TURN_STEPS
}

function noteGiant(view: BodyView, i: number, id: number, time: number, worldSeed: number, period: number): void {
  const from = lostAt(view, i, id, worldSeed)
  if (from === null || from.from === null) {
    return
  }
  const part = discPart(from.planet, from.host, time - from.from)
  if (part === null) {
    return
  }
  let disc = discs.get(id)
  if (disc === undefined) {
    const giant = newGiant(from)
    disc = hold(id, giant.disc, giant)
  }
  age(disc, part, over(LONE_TURN_S, view.age?.[i] ?? Infinity))
  if (disc.turned < 1) {
    const host = originRow(view, from.sysId)
    if (host >= 0) {
      towardOrigin(disc.light, view, i, host, period)
    } else if (disc.light.x === 0 && disc.light.y === 0) {
      towardLost(disc.light, from.planet, time - (view.age?.[i] ?? 0))
    }
  }
}

function forgetUnseen(held: Map<number, { seen: number }>): void {
  for (const [id, { seen }] of held) {
    if (seen !== pass) {
      held.delete(id)
    }
  }
}

/* Reads off the frame who alone in the dark still wears a disc, once a drawn frame, before anything asks. */
export function fillLoneDiscs(view: BodyView, time: number | undefined, worldSeed: number, period = 0): void {
  if (worldSeed !== seedNow) {
    seedNow = worldSeed
    lost.clear()
  }
  pass++
  if (time !== undefined && view.id !== undefined) {
    for (let i = 0; i < view.count; i++) {
      const id = view.id[i]
      if (view.kind[i] === Kind.Planet && ((view.flags?.[i] ?? 0) & Flag.Rogue) !== 0) {
        noteGiant(view, i, id, time, worldSeed, period)
      } else if (view.kind[i] === Kind.Star && isBrownDwarf(view.mass?.[i] ?? 0)) {
        const part = dwarfDiscPart(view.mass?.[i] ?? 0, view.age?.[i] ?? Infinity, pairAt(worldSeed, view, i, id) === null)
        if (part !== null) {
          age(discs.get(id) ?? hold(id, discWay(id), null), part, 1)
        }
      }
    }
  }
  forgetUnseen(discs)
  forgetUnseen(lost)
}

/* The disc of the lone body with this id as of the last frame drawn. */
export function loneDiscOf(id: number): LoneDisc | null {
  return discs.get(id) ?? null
}

/* How much of its lasting ring has come out of the disc the lone body `id` was born in: all of it without one. */
export function loneRingShare(id: number): number {
  return discs.get(id)?.stage.ring ?? 1
}

/* The close-up of a body frames its disc with it. */
export function framedWithDisc(target: CloseTarget, id: number): CloseTarget {
  const disc = discs.get(id)
  return disc === undefined ? target : { ...target, ringOuter: Math.max(target.ringOuter, disc.ratio) }
}
