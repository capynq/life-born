import { coverAt, onDisc, passOver, type Cover } from '../craftDiscs'
import type { Framebuffer } from '../framebuffer'
import { calmOf, forgetCalm } from './calmPace'
import { drawFerries, type FerryBase, type Ground } from './ferries'
import { forgetFerries } from './ferryRounds'
import { drawPad, padOf } from './landingPad'
import { inShadow, stationAt, type Vec } from './stationOrbit'
import { stageOf, type StationLook } from './stationRule'
import { stationPx } from './stationSize'
import { docksOf, drawStation, forgetPictures, type StationPaint, type StationPose } from './stationSprite'
import { FERRIES, HOMES_KEPT, SHOWN_FROM_PX, STATE, STATION } from './stations.constants'

/* The stations of one home and all that flies between them and the ground (LB-143), drawn with the craft of its system: after the close-up, behind the globe by its disc and before it over its face. */

export interface StationHome extends FerryBase {
  /* What its picture is dealt from: the same for the same people and world after a reload. */
  seed: number
  /* The people they belong to, or belonged to. */
  civ: number
  /* Real seconds, which run on while the others stand. */
  wall: number
  stations: readonly StationLook[]
  /* The towns and the turning of the ground; null while the globe is not made yet, and no ferries fly. */
  ground: { towns: readonly Vec[]; turns: number; day: number } | null
}

/* A station of the last draw, for the name tags and tests. */
export interface StationMark {
  key: number
  k: number
  civ: number
  look: StationLook
  x: number
  y: number
  z: number
  w: number
  cover: Cover
}

const marks: StationMark[] = []
const at: Vec = { x: 0, y: 0, z: 0 }

export function clearStationMarks(): void {
  marks.length = 0
}

export function stationMarks(): readonly StationMark[] {
  return marks
}

/* How many draws each home has had, up to all its parts: a station is cut in one and shown from the next, then its ferries come one a draw once there is ground for them, so no frame has to make them all. */
const come = new Map<number, number>()

/* Every home is new again, as when the universe changes. */
export function forgetStations(): void {
  come.clear()
  marks.length = 0
  forgetFerries()
  forgetCalm()
  forgetPictures()
}

function partsOf(key: number, most: number): number {
  const had = come.get(key) ?? 0
  come.delete(key)
  come.set(key, Math.min(most, had + 1))
  if (come.size > HOMES_KEPT) {
    come.delete(come.keys().next().value as number)
  }
  return had
}

/* Draws them all, the farther ones first. Returns the pixels written. */
export function drawStations(fb: Framebuffer, home: StationHome): number {
  if (home.stations.length === 0 || home.at.r < SHOWN_FROM_PX || home.alpha <= 0) {
    return 0
  }
  const calm = calmOf(home.key, home, home.ground?.day ?? 0)
  const h: StationHome = { ...home, time: calm.time }
  let n = 0
  const live = h.stations.some((s) => s.state === STATE.live)
  const pad = h.ground !== null && h.ground.towns.length === 0 ? padOf(h.seed) : null
  const ground: Ground | null = h.ground === null ? null : pad === null ? h.ground : { ...h.ground, towns: [pad] }
  if (live && pad !== null && ground !== null) {
    n += drawPad(fb, pad, h.at, h.disc, ground.turns)
  }
  const order = h.stations.map((_, k) => k).sort((a, b) => stationAt(h, a, at).z - stationAt(h, b, at).z)
  const parts = partsOf(h.key, ground === null ? 2 * h.stations.length : Infinity)
  for (const k of order) {
    if (parts < 2 * k) {
      continue
    }
    const look = h.stations[k]
    const stage = stageOf(look)
    stationAt(h, k, at)
    const paint: StationPaint = { family: h.family, stage, state: look.state, seed: h.seed + k }
    const pose: StationPose = { x: h.at.x + h.at.r * at.x, y: h.at.y + h.at.r * at.y, w: stationPx(look.grown, h.zoom, h.at.r) * h.alpha, light: h.light, night: inShadow(at, h.light), clock: h.clock }
    const { z } = at
    const docks = docksOf(paint, pose)
    if (parts === 2 * k) {
      continue
    }
    passOver(z > 0 ? h.disc : -1)
    marks.push({ key: h.key, k, civ: h.civ, look, x: pose.x, y: pose.y, z, w: pose.w, cover: coverAt(pose.x, pose.y, pose.w) })
    n += drawStation(fb, paint, pose, onDisc)
    passOver(-1)
    if (look.state === STATE.live && ground !== null) {
      n += drawFerries(fb, h, { k, z, px: Math.floor(pose.x), py: Math.floor(pose.y), docks }, { ...ground, turns: ground.turns + (calm.ground - home.time) * (ground.day > 0 ? 1 / ground.day : 0) }, calm, Math.min(look.ferries, parts - 2 * h.stations.length - k * FERRIES[STATION.city]))
    }
  }
  return n
}
