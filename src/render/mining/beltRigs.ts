import { hash32 } from '../../sim/rng'
import type { BeltSpec } from '../../systems/types'
import { onDisc } from '../craftDiscs'
import { drawCraft, putCraftPixel, type Craft } from '../craftDraw'
import { smoothstep } from '../flight'
import type { Framebuffer } from '../framebuffer'
import { familyOf, type Family } from '../ships/family'
import { PURPOSE } from '../ships/ships.constants'
import { STATE } from '../stations/stations.constants'
import { putPicture } from '../stations/stationPut'
import { bakeBelt } from '../systemBelts'
import { BELT_LOOK } from '../systemSpace.constants'
import type { MineMark } from './gasScoop'
import { BESIDE, CLAIM_FROM_PX, CLAIMS, DAY_GLOW, HAUL_BURN, HAUL_REST, HAUL_S, RIG_APART } from './mining.constants'
import { pictureOf } from './miningPicture'
import { rigPx, rigShipPx } from './miningSize'
import { rigPlan } from './rigPlan'

/* Rigs on real rocks of a belt as systemBelts.ts lays them (LB-143), each with a few loose rocks it has claimed beside it and one ship that goes to them and back. */

export interface BeltView {
  /* The seed the belt itself is laid from, and the star it goes round. */
  seed: number
  belt: BeltSpec
  sx: number
  sy: number
  zoom: number
  /* How much of the belt is there, 0 to 1. */
  alpha: number
  /* The seconds the belt turns by, and those the ships fly by. */
  t: number
  clock: number
}

export interface Miners {
  seed: number
  family: Family
  state: number
  count: number
}

/* One rock a rig stands on. */
interface Berth {
  rock: number
  r: number
  bearing: number
  turn: number
  /* From the corner its pixels are laid at to its middle. */
  mid: number
}

/* A belt's berths as each people there has them. */
interface Held {
  seed: number
  byPeople: Map<number, Berth[]>
}

const TAU = 2 * Math.PI
const UNIT = 1 / 4294967296
const held = new WeakMap<BeltSpec, Held>()
const craft: Craft = { purpose: PURPOSE.miner, family: familyOf(0, 0, 0), len: 0, light: 0, burn: 0 }

const apart = (a: number, b: number): number => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)))

/* The belt's biggest rocks in the order rigs come to them: a longer list keeps the shorter one's, so a new rig never moves an old one. */
export function berthsOf(v: Pick<BeltView, 'seed' | 'belt'>, own: number): readonly Berth[] {
  let kept = held.get(v.belt)
  if (kept === undefined || kept.seed !== v.seed) {
    kept = { seed: v.seed, byPeople: new Map() }
    held.set(v.belt, kept)
  }
  const was = kept.byPeople.get(own)
  if (was !== undefined) {
    return was
  }
  const b = bakeBelt(v.seed, v.belt)
  const all: Berth[] = []
  for (let k = 0; k < b.r.length; k++) {
    if (b.size[k] >= 2) {
      all.push({ rock: k, r: b.r[k], bearing: b.bearing[k], turn: b.turn[k], mid: b.size[k] / 2 })
    }
  }
  const order = (q: Berth): number => (q.mid > 1 ? 0 : 1) + hash32(own, q.rock) * UNIT
  all.sort((p, q) => order(p) - order(q))
  const berths: Berth[] = []
  for (const q of all) {
    if (berths.every((p) => apart(p.bearing, q.bearing) > RIG_APART)) {
      berths.push(q)
    }
  }
  kept.byPeople.set(own, berths)
  return berths
}

function drawClaim(fb: Framebuffer, x: number, y: number, w: number, look: (typeof BELT_LOOK)['asteroid'], light: number): number {
  const size = w >= 9 ? 3 : 2
  let n = 0
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      if (size === 3 && i !== 1 && j !== 1 && (i + j) % 4 === 0) {
        continue
      }
      const facing = (i - (size - 1) / 2) * Math.cos(light) + (j - (size - 1) / 2) * Math.sin(light)
      n += putCraftPixel(fb, x - size / 2 + i, y - size / 2 + j, facing > 0.3 ? look.face : facing > -0.4 ? look.lit : look.mid)
    }
  }
  return n
}

const claimOf = (number: number): readonly [number, number] => CLAIMS[((number % CLAIMS.length) + CLAIMS.length) % CLAIMS.length]
const bearingOf = ([ahead, aside]: readonly [number, number]): number => Math.atan2(aside, ahead)

/* Draws one rig's ship on its way from the rig at (x, y) to a claim and back; at rest it swings round to its next way. */
function drawHauler(fb: Framebuffer, x: number, y: number, w: number, along: number, own: number, v: BeltView, id: number, marks: MineMark[]): number {
  const round = v.clock / HAUL_S + hash32(own, 5) * UNIT
  const number = Math.floor(round)
  const u = round - number
  const half = HAUL_REST / 2
  const fly = 0.5 - HAUL_REST
  const claim = claimOf(number)
  const out = smoothstep((u - half) / fly) - smoothstep((u - half - fly - HAUL_REST) / fly)
  let a = bearingOf(claim)
  let turned = smoothstep((u - half - fly) / HAUL_REST)
  if (u < half || u > 1 - half) {
    const swing = smoothstep(u < half ? (u + half) / HAUL_REST : (u - 1 + half) / HAUL_REST)
    const from = bearingOf(claimOf(u < half ? number - 1 : number))
    const to = bearingOf(claimOf(u < half ? number : number + 1))
    a = from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * swing
    turned = 1 - swing
  }
  const near = BESIDE * w
  const d = near + (Math.hypot(...claim) * w - near - craft.len * 0.8) * out
  const px = x + Math.cos(along + a) * d
  const py = y + Math.sin(along + a) * d
  craft.burn = out > 0.02 && out < 0.98 ? HAUL_BURN : 0
  marks.push({ kind: 'hauler', id, x: px, y: py, z: 0, len: craft.len })
  return drawCraft(fb, craft, px, py, along + a + Math.PI * turned, false)
}

/* Draws a people's rigs in one belt. Returns the pixels written. */
export function drawRigs(fb: Framebuffer, m: Miners, v: BeltView, marks: MineMark[]): number {
  const w = rigPx(v.zoom) * v.alpha
  if (w < 0.5 || m.count <= 0) {
    return 0
  }
  const live = m.state === STATE.live
  const look = BELT_LOOK[v.belt.kind]
  const berths = berthsOf(v, m.seed)
  const ox = Math.round(v.sx)
  const oy = Math.round(v.sy)
  let n = 0
  for (let k = 0; k < Math.min(m.count, berths.length); k++) {
    const q = berths[k]
    const a = q.bearing + v.t * q.turn
    const x = ox + Math.round(Math.cos(a) * q.r * v.zoom) + q.mid
    const y = oy + Math.round(Math.sin(a) * q.r * v.zoom) + q.mid
    const reach = 3.5 * w
    if (x < -reach || y < -reach || x > fb.width + reach || y > fb.height + reach) {
      continue
    }
    const own = hash32(m.seed, 700 + q.rock)
    const light = a + Math.PI
    const along = a + TAU / 4
    if (w >= CLAIM_FROM_PX) {
      for (const [ahead, aside] of CLAIMS) {
        n += drawClaim(fb, x + (ahead * Math.cos(along) - aside * Math.sin(along)) * w, y + (ahead * Math.sin(along) + aside * Math.cos(along)) * w, w, look, light)
      }
    }
    const pen = pictureOf({ kind: v.belt.kind, family: m.family, state: m.state, seed: own, plan: rigPlan(v.belt.kind, m.state, own) }, w, light, false)
    marks.push({ kind: 'rig', id: k, x, y, z: 0, len: w })
    n += putPicture(fb, pen, x, y, DAY_GLOW, onDisc)
    if (live) {
      craft.family = m.family
      craft.light = light
      craft.len = rigShipPx(v.zoom) * v.alpha
      n += drawHauler(fb, x, y, w, along, own, v, k, marks)
    }
  }
  return n
}
