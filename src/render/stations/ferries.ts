import { hash32 } from '../../sim/rng'
import { onDisc, passOver } from '../craftDiscs'
import { drawCraft, drawTrailPixel, putCraftPixel, sternPx, trailPx, type Craft } from '../craftDraw'
import { flowMark } from '../craftMarks'
import type { End } from '../craftWay'
import { smoothstep } from '../flight'
import type { Framebuffer } from '../framebuffer'
import { C } from '../palette'
import { familyOf, type Family } from '../ships/family'
import { shipPx } from '../ships/shipSize'
import { PURPOSE } from '../ships/ships.constants'
import { ferryShare, type Calm } from './calmPace'
import { legNow, roundOf, type Field, type Landing } from './ferryRounds'
import { groundAt, wayAt } from './ferryWay'
import type { Dock } from './stationPen'
import { groundPace } from './groundPace'
import { headingAt, type StationOrbit, type Vec } from './stationOrbit'
import { FERRY_FROM, FERRY_ROUND, FERRY_WAY, FERRY_WAY_S, GROUND_SIZE, GROWN_AT, LIFTED_AT, LOOK_AHEAD, SHADOW_FROM_PX, SHADOW_TO, TURN_OUT } from './stations.constants'

/* A station's ferries (LB-143): each has a dock of its own and goes round between it and the towns below: up, a stay at the dock, down to a town, a moment on the ground, and up again from that same town. Which towns, and by which side of the world, is `ferryRounds.ts`. */

export interface Ground {
  /* Unit vectors on the map; never empty. */
  towns: readonly Vec[]
  /* How far the globe has turned, and the seconds of one turn; 0 where it does not turn by the clock (a locked world). */
  turns: number
  day: number
}

export interface FerryBase extends StationOrbit {
  key: number
  family: Family
  at: End
  disc: number
  /* The star's bearing. */
  light: number
  zoom: number
  /* 0 to 1: how far the craft of this system have come in. */
  alpha: number
}

/* A station as the ferries need it: its number, how far before its world it is, the way it goes, its middle pixel and its docks. */
export interface Berth {
  k: number
  z: number
  px: number
  py: number
  docks: readonly Dock[]
}

const UNIT = 1 / 4294967296
const FERRIES_A_STATION = 8
const STATIONS_A_HOME = 4
const { up: UP, dock: STAY, down: DOWN, ground: REST } = FERRY_ROUND
const WHOLE = UP + STAY + DOWN + REST

const craft: Craft = { purpose: PURPOSE.shuttle, family: familyOf(0, 0, 0), len: 0, light: 0, burn: 0 }
const mouth: Vec = { x: 0, y: 0, z: 0 }
const stands: Vec = { x: 0, y: 0, z: 0 }
const spot: Vec = { x: 0, y: 0, z: 0 }
const via: Vec = { x: 0, y: 0, z: 0 }
const ahead: Vec = { x: 0, y: 0, z: 0 }
const going: Vec = { x: 0, y: 0, z: 0 }

const turnBetween = (a: number, b: number, t: number): number => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t

function drawShadow(fb: Framebuffer, b: FerryBase, at: Vec, heading: number, len: number): void {
  const far = Math.hypot(at.x, at.y, at.z)
  const high = far - 1
  const x = b.at.x + (b.at.r * at.x) / far - Math.cos(b.light) * high * b.at.r * 0.5
  const y = b.at.y + (b.at.r * at.y) / far - Math.sin(b.light) * high * b.at.r * 0.5
  if (Math.hypot(x - b.at.x, y - b.at.y) > b.at.r - 2) {
    return
  }
  const half = Math.max(1, Math.round(len * 0.2))
  for (let i = -half; i <= half; i++) {
    putCraftPixel(fb, x + Math.cos(heading) * i, y + Math.sin(heading) * i, C.abyss)
  }
}

/* The direction a way bends through: ahead of the station at 1, behind it at -1, and over its orbit between them, so a change of side never brings the way through the world's middle. */
function sideways(side: number): void {
  const over = -Math.sqrt(Math.max(0, 1 - side * side)) / Math.hypot(mouth.x, mouth.y, mouth.z)
  via.x = going.x * side + (going.y * mouth.z - going.z * mouth.y) * over
  via.y = going.y * side + (going.z * mouth.x - going.x * mouth.z) * over
  via.z = going.z * side + (going.x * mouth.y - going.y * mouth.x) * over
}

/* Draws one ferry of station `k`, `s` of the way up from its town, going up or down, or lying at the dock. */
function drawFerry(fb: Framebuffer, b: FerryBase, k: number, dock: Dock, to: Landing, turns: number, s: number, rising: boolean, len: number, mark: ReturnType<typeof flowMark>): number {
  const { x, y, r } = b.at
  headingAt(b, k, going)
  groundAt(to.town, turns, stands)
  sideways(to.side)
  wayAt(stands, mouth, via, dock, s, spot)
  const share = smoothstep(s / LIFTED_AT) * (GROUND_SIZE + (1 - GROUND_SIZE) * smoothstep(s / GROWN_AT))
  craft.len = len * share
  const lies = Math.atan2(-dock.dy, -dock.dx)
  let heading = lies
  if (s < 1) {
    const s0 = Math.max(0, s - LOOK_AHEAD)
    const s1 = Math.min(1, s + LOOK_AHEAD)
    wayAt(stands, mouth, via, dock, s1, ahead)
    let hx = ahead.x
    let hy = ahead.y
    wayAt(stands, mouth, via, dock, s0, ahead)
    hx -= ahead.x
    hy -= ahead.y
    const way = rising ? Math.atan2(hy, hx) : Math.atan2(-hy, -hx)
    heading = turnBetween(lies, way, rising ? 1 : smoothstep((1 - s) / TURN_OUT))
  }
  const px = x + r * spot.x
  const py = y + r * spot.y
  let n = 0
  const trail = s >= 1 ? 0 : Math.round(trailPx(craft.len) * (rising ? 1 : 0.6))
  for (let k = trail - 1; k >= 0; k--) {
    const back = ((sternPx(craft.len) + k) / (FERRY_WAY * r)) * 1.3
    const t = rising ? s - back : s + back
    if (t <= 0 || t >= 1) {
      continue
    }
    wayAt(stands, mouth, via, dock, t, ahead)
    passOver(ahead.z > 0 ? b.disc : -1)
    n += drawTrailPixel(fb, x + r * ahead.x, y + r * ahead.y, k / trail)
  }
  const over = passOver(spot.z > 0 ? b.disc : -1)
  if (over && craft.len >= SHADOW_FROM_PX && s < SHADOW_TO) {
    drawShadow(fb, b, spot, heading, craft.len)
  }
  craft.burn = s >= 1 ? 0 : rising ? 1 - 0.75 * smoothstep(s / 0.6) : 0.2 + 0.65 * smoothstep((0.35 - s) / 0.25)
  mark.x = px
  mark.y = py
  mark.len = craft.len
  mark.hidden = onDisc(Math.floor(px), Math.floor(py))
  n += drawCraft(fb, craft, px, py, heading, over)
  passOver(-1)
  return n
}

/* The ferries of one station, `count` of them, the last drawn smaller by its fraction, over their own ground. Returns the pixels written. */
export function drawFerries(fb: Framebuffer, b: FerryBase, berth: Berth, ground: Ground, calm: Calm, count: number): number {
  const { r } = b.at
  craft.family = b.family
  craft.light = b.light
  const field: Field = { orbit: b, towns: ground.towns, turns: ground.turns, k: berth.k, pace: { spin: groundPace({ key: b.key, clock: b.clock, time: calm.ground, turns: ground.turns, day: ground.day }).spin, run: calm.run } }
  let n = 0
  for (let k = 0; k < Math.min(count, berth.docks.length); k++) {
    const [from, full] = FERRY_FROM[k]
    const id = berth.k * FERRIES_A_STATION + k
    /* Lanes between worlds have keys from 0 up, so these are below it. */
    const key = -(b.key * FERRIES_A_STATION * STATIONS_A_HOME + id) - 1
    const own = hash32(b.seed, 500 + id)
    /* The seconds of one way, and how many ways it has flown. */
    const second = FERRY_WAY_S / (0.92 + 0.16 * hash32(own, 1) * UNIT)
    const phase = b.clock / second + own * UNIT * WHOLE
    const number = Math.floor(phase / WHOLE)
    const u = phase - number * WHOLE
    const shown = smoothstep((r - from) / (full - from)) * b.alpha * Math.min(1, count - k) * ferryShare(b.key, id, u >= UP && (u < UP + STAY || u >= UP + STAY + DOWN))
    if (shown <= 0) {
      continue
    }
    const dock = berth.docks[k]
    const len = shipPx(PURPOSE.shuttle, b.zoom) * shown
    mouth.x = (berth.px + dock.x + (dock.dx * len) / 2 - b.at.x) / r
    mouth.y = (berth.py + dock.y + (dock.dy * len) / 2 - b.at.y) / r
    mouth.z = berth.z
    const mark = flowMark(key, id)
    mark.len = 0
    if (u >= UP + STAY + DOWN) {
      continue
    }
    const round = roundOf(key, number, b.clock - u * second, second, own, field)
    const rising = u < UP + STAY
    const s = rising ? Math.min(1, u / UP) : 1 - (u - UP - STAY) / DOWN
    n += drawFerry(fb, b, berth.k, dock, legNow(rising ? round.up : round.down, b.clock), ground.turns, s, rising, len, mark)
  }
  return n
}
