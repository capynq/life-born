import { bayer } from '../dither'
import { coverAt, onDisc, passOver, type Cover } from '../craftDiscs'
import { drawCraft, drawTrailPixel, putCraftPixel, sternPx, trailPx, type Craft } from '../craftDraw'
import type { End } from '../craftWay'
import { smoothstep } from '../flight'
import type { Framebuffer } from '../framebuffer'
import { familyOf, type Family } from '../ships/family'
import { PURPOSE } from '../ships/ships.constants'
import type { Dock } from '../stations/stationPen'
import { inShadow, type Vec } from '../stations/stationOrbit'
import { putPicture } from '../stations/stationPut'
import { depotPlan, tanksAt } from './depotPlan'
import { DAY_GLOW, LEAVE_BY, LOOK_AHEAD, NIGHT_GLOW, SCOOP_BURN, SKIM, WAKE, WAKE_INKS } from './mining.constants'
import { pictureOf } from './miningPicture'
import { depotPx, scoopShipPx } from './miningSize'
import { aheadAt, depotTurn, flightOf, heightAt, placeAt } from './scoopWay'

/* A gas scoop (LB-143): a tank station low over a giant, and ships that dive from it to the cloud tops, draw a wake through them and climb back to its docks. Behind the giant its disc hides them. */

export interface Scoop {
  /* The people it belongs to. */
  civ: number
  /* The same for the same people and giant, and for no other. */
  seed: number
  family: Family
  grown: number
  state: number
  ships: number
  at: End
  disc: number
  /* The star's bearing. */
  light: number
  zoom: number
  alpha: number
  clock: number
}

/* A ship or a depot as drawn last, for tests and lab sheets. */
export interface MineMark {
  kind: 'depot' | 'scoop' | 'rig' | 'hauler'
  id: number
  x: number
  y: number
  z: number
  len: number
  /* Of a depot alone, which the pointer names. */
  depot?: { civ: number; state: number; seed: number; cover: Cover }
}

const craft: Craft = { purpose: PURPOSE.miner, family: familyOf(0, 0, 0), len: 0, light: 0, burn: 0 }
const depot: Vec = { x: 0, y: 0, z: 0 }
const spot: Vec = { x: 0, y: 0, z: 0 }
const next: Vec = { x: 0, y: 0, z: 0 }

const turnBetween = (a: number, b: number, t: number): number => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t

/* A wake through the cloud tops, wider and thinner the older it is. */
function drawWake(fb: Framebuffer, s: Scoop, a: number, v: number): number {
  const { x, y, r } = s.at
  const deep = smoothstep((SKIM + 0.035 - heightAt(v)) / 0.03)
  const steps = Math.ceil(WAKE * r * deep)
  let n = 0
  for (let k = steps - 1; k > 0; k--) {
    const age = k / steps
    placeAt(s.seed, a - (WAKE * k) / steps, 1, next)
    if (next.z <= 0) {
      continue
    }
    passOver(s.disc)
    const px = Math.floor(x + r * next.x)
    const py = Math.floor(y + r * next.y)
    const wide = Math.round(age * Math.min(2.4, r / 40))
    for (const side of wide === 0 ? [0] : [-wide, wide]) {
      if (bayer(px, py + side) > age * 0.9) {
        n += putCraftPixel(fb, px, py + side, WAKE_INKS[Math.min(WAKE_INKS.length - 1, Math.floor(age * WAKE_INKS.length))])
      }
    }
  }
  return n
}

function drawShip(fb: Framebuffer, s: Scoop, k: number, docks: readonly Dock[], base: { x: number; y: number }, marks: MineMark[]): number {
  const { x, y, r } = s.at
  const v = flightOf(s.seed, s.clock, k, s.ships)
  const turn = depotTurn(s.seed, s.clock)
  const dock = docks[k % docks.length]
  craft.len = scoopShipPx(s.zoom, r) * s.alpha
  /* The dock's mouth from the station's own middle, which a ship leaves and comes back to. */
  const tied = 1 - smoothstep(Math.min(v, 1 - v) / LEAVE_BY)
  const mx = (base.x + dock.x + (dock.dx * craft.len) / 2 - x - r * depot.x) * tied
  const my = (base.y + dock.y + (dock.dy * craft.len) / 2 - y - r * depot.y) * tied
  const a = turn + aheadAt(v)
  placeAt(s.seed, turn + aheadAt(v + LOOK_AHEAD), heightAt(Math.min(1, v + LOOK_AHEAD)), next)
  placeAt(s.seed, a, heightAt(v), spot)
  const way = Math.atan2(next.y - spot.y, next.x - spot.x)
  const heading = turnBetween(way, Math.atan2(-dock.dy, -dock.dx), tied)
  const px = x + r * spot.x + mx
  const py = y + r * spot.y + my
  let n = v > 0 ? drawWake(fb, s, a, v) : 0
  const climbing = v > 0.5
  const trail = v > 0 && tied < 0.5 ? Math.round(trailPx(craft.len) * (climbing ? 1 : 0.5)) : 0
  passOver(spot.z > 0 ? s.disc : -1)
  for (let j = trail - 1; j >= 0; j--) {
    const back = sternPx(craft.len) + j
    n += drawTrailPixel(fb, px - Math.cos(heading) * back, py - Math.sin(heading) * back, j / trail)
  }
  craft.family = s.family
  craft.light = s.light
  craft.burn = v === 0 ? 0 : climbing ? SCOOP_BURN : SCOOP_BURN * 0.4
  const over = passOver(spot.z > 0 ? s.disc : -1)
  marks.push({ kind: 'scoop', id: k, x: px, y: py, z: spot.z, len: craft.len })
  n += drawCraft(fb, craft, px, py, heading, over)
  passOver(-1)
  return n
}

/* Draws a giant's tank station and its ships, the farther first. Returns the pixels written. */
export function drawScoop(fb: Framebuffer, s: Scoop, marks: MineMark[]): number {
  const w = depotPx(s.grown, s.zoom, s.at.r) * s.alpha
  if (w < 0.5) {
    return 0
  }
  placeAt(s.seed, depotTurn(s.seed, s.clock), heightAt(0), depot)
  const night = inShadow(depot, s.light)
  const tanks = tanksAt(s.grown)
  const pen = pictureOf({ kind: `depot${tanks}`, family: s.family, state: s.state, seed: s.seed, plan: depotPlan(s.family, s.state, tanks) }, w, s.light, night)
  const x = s.at.x + s.at.r * depot.x
  const y = s.at.y + s.at.r * depot.y
  const base = { x: Math.floor(x), y: Math.floor(y) }
  const docks: readonly Dock[] = pen.docks.length > 0 ? pen.docks : [{ x: 0.5, y: Math.round(w * 0.5) + 1.5, dx: 0, dy: 1 }]
  passOver(depot.z > 0 ? s.disc : -1)
  marks.push({ kind: 'depot', id: 0, x, y, z: depot.z, len: w, depot: { civ: s.civ, state: s.state, seed: s.seed, cover: coverAt(x, y, w) } })
  let n = putPicture(fb, pen, x, y, night ? NIGHT_GLOW : DAY_GLOW, onDisc)
  passOver(-1)
  for (let k = 0; k < s.ships; k++) {
    n += drawShip(fb, s, k, docks, base, marks)
  }
  return n
}
