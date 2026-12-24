import type { ColonyLook } from '../render/colonies/colonyRule'
import type { Cover } from '../render/craftDiscs'
import { legMarks, type LegMark } from '../render/craftMarks'
import { guardMarks, type GuardMark } from '../render/guard/drawGuard'
import { miningMarks } from '../render/mining/drawMining'
import type { MineMark } from '../render/mining/gasScoop'
import { TRIP_HOLD_PX, TRIP_HOLD_S } from '../render/sceneTraffic.constants'
import { sightMarks, type SightMark } from '../render/sights/drawSight'
import { SIGHT } from '../render/sights/sights.constants'
import { stationMarks, type StationMark } from '../render/stations/drawStations'
import { STATE } from '../render/stations/stations.constants'
import { yardMarks, type YardMark } from '../render/yards/drawYard'
import { civWord } from '../names/civNames'
import { stationMarkOf } from '../ui/stripWorksRule'
import { WORKS_TIP } from '../ui/worksText'
import { DISC_MOST, HOVER_LEAST_PX, HOVER_MARGIN_PX, OVER_DISC_PX } from './worksHover.constants'

/* The hover of what a people has built or flies round its worlds (LB-143): of the marks of the last draw, the one nearest the pointer within its drawn size and a small margin, in plain words. A mark tells whose it is, what it is and which discs hide it: nothing here is guessed from places. All places are framebuffer pixels. */

export interface WorksWorld {
  /* The universe's seed. */
  seed: number
  /* A system by its name, '' when it has none. */
  nameOf(sysId: number): string
}

export interface WorkHover {
  x: number
  y: number
  /* The radius of the ring round it. */
  px: number
  /* How far the pointer is from its middle. */
  off: number
  text: string
}

/* A mark as the pointer meets it: `key` says which thing it is from draw to draw, whatever else is drawn. */
interface Thing {
  x: number
  y: number
  len: number
  cover: Cover
  key(): string
  words(w: WorksWorld): string
}

type Depot = MineMark & Required<Pick<MineMark, 'depot'>>

const stationThing = (m: StationMark): Thing => ({
  x: m.x,
  y: m.y,
  len: m.w,
  cover: m.cover,
  key: () => `station|${m.key}|${m.civ}|${m.k}`,
  words: ({ seed }) => stationMarkOf(m.look, civWord(seed, m.civ)).tip,
})

const guardThing = (m: GuardMark): Thing => ({
  x: m.x,
  y: m.y,
  len: m.len,
  cover: m.cover,
  key: () => `guard|${m.place}|${m.key}`,
  words: ({ seed }) => (m.wreck ? WORKS_TIP.wreck : m.foe ? WORKS_TIP.otherSide : WORKS_TIP.guards)(civWord(seed, m.civ)),
})

const depotThing = ({ x, y, len, depot }: Depot): Thing => ({
  x,
  y,
  len,
  cover: depot.cover,
  key: () => `depot|${depot.seed}`,
  words: ({ seed }) => (depot.state === STATE.broken ? WORKS_TIP.depotBroken : depot.state === STATE.dark ? WORKS_TIP.depotDark : WORKS_TIP.depot)(civWord(seed, depot.civ)),
})

const yardThing = ({ kind, k, of, x, y, len, cover }: YardMark): Thing => ({
  x,
  y,
  len,
  cover,
  key: () => `yard|${of.sysId}|${of.slot}|${of.civ}|${kind}|${k}`,
  words: ({ seed }) => (of.swarm ? WORKS_TIP.yardSwarm : of.big ? WORKS_TIP.yardShip : WORKS_TIP.yard)(civWord(seed, of.civ)),
})

const sightThing = (m: SightMark): Thing => ({
  x: m.x,
  y: m.y,
  len: m.len,
  cover: m.cover,
  key: () => `sight|${m.sysId}|${m.civ}|${m.kind}|${m.k}`,
  words: ({ seed }) => (m.kind === SIGHT.derelict ? WORKS_TIP.derelict : m.kind === SIGHT.fleet ? WORKS_TIP.fleet : WORKS_TIP.flagship)(civWord(seed, m.civ)),
})

function legWords({ leg }: LegMark, w: WorksWorld): string {
  const what = WORKS_TIP.launch(leg.probe, civWord(w.seed, leg.civ))
  const place = w.nameOf(leg.far)
  return place === '' ? what : leg.inbound ? WORKS_TIP.from(what, place) : WORKS_TIP.to(what, place)
}

const legThing = (m: LegMark): Thing => ({
  x: m.x,
  y: m.y,
  len: m.len,
  cover: m.cover,
  key: () => `leg|${m.sysId}|${m.leg.far}|${m.leg.civ}|${m.leg.slot}|${m.leg.inbound}|${m.leg.probe}`,
  words: (w) => legWords(m, w),
})

/* Belt rigs, haulers and scoops are a quiet part of the scene and stay without a name. */
const isDepot = (m: MineMark): m is Depot => m.depot !== undefined

const things = (): Thing[] => [
  ...stationMarks().map(stationThing),
  ...guardMarks().map(guardThing),
  ...miningMarks().filter(isDepot).map(depotThing),
  ...yardMarks().map(yardThing),
  ...sightMarks().map(sightThing),
  ...legMarks().map(legThing),
]

const middleHidden = ({ x, y, cover: { hide } }: Thing): boolean => hide.some((d) => Math.hypot(x - d.x, y - d.y) < d.r)

/* Whether the pointer, `off` from the middle, is on this thing and not on what lies before it: behind a disc it is out of sight, and one that is wholly behind shows no margin round it; before a disc only its own hull counts, and only one that is small beside that disc and large enough to aim at. */
function reaches(thing: Thing, x: number, y: number, off: number): boolean {
  const { len, cover: { hide, before } } = thing
  const half = len / 2
  if (off > Math.max(HOVER_LEAST_PX, half + HOVER_MARGIN_PX) || hide.some((d) => Math.hypot(x - d.x, y - d.y) < d.r)) {
    return false
  }
  const onHull = off <= half
  if (!onHull && middleHidden(thing)) {
    return false
  }
  return before === null || Math.hypot(x - before.x, y - before.y) > before.r || (onHull && len >= OVER_DISC_PX && half <= before.r * DISC_MOST)
}

/* What was named last, and where the pointer was then: it keeps its words for TRIP_HOLD_S under a still pointer while it is drawn and in sight, as a real trip's craft does. */
const held = { key: '', x: 0, y: 0, at: 0 }

function heldThing(all: readonly Thing[], x: number, y: number, at: number): Thing | null {
  if (held.key === '' || at < held.at || at - held.at > TRIP_HOLD_S || Math.hypot(x - held.x, y - held.y) > TRIP_HOLD_PX) {
    held.key = ''
    return null
  }
  return all.find((t) => t.key() === held.key && !middleHidden(t)) ?? null
}

/* Null for nothing there. */
export function worksHoverAt(x: number, y: number, at: number, w: WorksWorld): WorkHover | null {
  const all = things()
  const offOf = (t: Thing): number => Math.hypot(t.x - x, t.y - y)
  let found: Thing | null = null
  for (const t of all) {
    const off = offOf(t)
    if ((found === null || off < offOf(found)) && reaches(t, x, y, off)) {
      found = t
    }
  }
  if (found !== null) {
    const key = found.key()
    if (key !== held.key) {
      Object.assign(held, { key, x, y, at })
    }
  }
  const pick = found ?? heldThing(all, x, y, at)
  return pick === null ? null : { x: pick.x, y: pick.y, px: Math.max(HOVER_LEAST_PX, pick.len / 2), off: offOf(pick), text: pick.words(w) }
}

/* What a moon's name is followed by where a people has a base on it, '' for none. */
export const moonBaseWord = (base: Pick<ColonyLook, 'ruined' | 'lit'> | null): string => (base === null ? '' : base.ruined ? WORKS_TIP.moonBaseRuin : base.lit > 0 ? WORKS_TIP.moonBase : WORKS_TIP.moonBaseDark)
