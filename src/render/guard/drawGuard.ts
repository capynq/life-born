import { hash32 } from '../../sim/rng'
import { edgeInk, MAP_INK } from '../civInk'
import { coverAt, passOver, type Cover } from '../craftDiscs'
import { drawCraft, putCraftPixel, type Craft } from '../craftDraw'
import type { End } from '../craftWay'
import type { Framebuffer } from '../framebuffer'
import { C } from '../palette'
import { familyOf, type Family } from '../ships/family'
import { METALS, PURPOSE } from '../ships/ships.constants'
import { SLOTS } from '../stations/stations.constants'
import { shownOver } from '../stations/stationSize'
import type { TagDisc } from '../systemTag'
import { GUARD_BURN, HALF, LAMP_FROM_PX, LAMP_GLOW, LAMP_PERIOD, PAIR_APART, PAIR_FROM_PX, RISEN_METAL, SIDE, SPECK_SPREAD, SPECKS, TUMBLE_PERIOD, WRECK_HULL_PX } from './guard.constants'
import { shipAt, wreckAt, type Course } from './guardOrbit'
import { fieldSeed, wreckAge, wreckLife, type GuardShip, type GuardSite, type WreckField } from './guardRule'
import { presence, siteReach, warshipPx } from './guardSize'
import { forgetWrecks, wreckPicture } from './wreckPicture'

/* The warships round a world at war and the wrecks after it (LB-143, step 7), drawn with the craft of its system. */

export interface GuardView {
  /* The universe's seed. */
  seed: number
  sysId: number
  at: End
  disc: number
  light: number
  zoom: number
  alpha: number
  /* The seconds the stations go by, and the world's year. */
  clock: number
  year: number
}

/* A ship or wreck of the last draws, for tests and lab sheets. */
export interface GuardMark {
  key: string
  /* Whose it is or was, and a number of its world's own. */
  civ: number
  place: number
  wreck: boolean
  foe: boolean
  x: number
  y: number
  z: number
  len: number
  cover: Cover
}

const TAU = 2 * Math.PI
const UNIT = 1 / 4294967296
const marks: GuardMark[] = []
const discs: TagDisc[] = []
const at: Course = { x: 0, y: 0, z: 0, heading: 0 }
const craft: Craft = { purpose: PURPOSE.warship, family: familyOf(0, 0, 0), len: 0, light: 0, burn: GUARD_BURN }
const risen = new Map<Family, Family>()

export const guardMarks = (): readonly GuardMark[] => marks

/* The room each site drawn last takes, for the names beside it. */
export const guardDiscs = (): readonly TagDisc[] => discs

export function clearGuard(): void {
  marks.length = 0
  discs.length = 0
}

/* Everything kept is let go, as when the universe changes. */
export function forgetGuard(): void {
  clearGuard()
  risen.clear()
  forgetWrecks()
}

/* A side's hulls: those that rose fly their people's own in another metal. */
export function sideFamily(seed: number, civ: number, hue: number, side: number): Family {
  const own = familyOf(seed, civ, hue)
  if (side !== SIDE.risen) {
    return own
  }
  let other = risen.get(own)
  if (other === undefined) {
    other = { ...own, metal: (own.metal + RISEN_METAL) % METALS }
    risen.set(own, other)
  }
  return other
}

function drawLamp(fb: Framebuffer, s: GuardShip, x: number, y: number, clock: number): void {
  const ink = s.foe ? MAP_INK.front : edgeInk(s.hue)
  const breath = s.foe ? 0.6 + 0.4 * Math.sin((TAU * clock) / LAMP_PERIOD + s.k) : 0.5
  if (putCraftPixel(fb, x, y, ink) > 0) {
    fb.emit(x, y, ink, LAMP_GLOW * breath)
  }
}

function drawLamps(fb: Framebuffer, s: GuardShip, x: number, y: number, clock: number): void {
  const off = craft.len < PAIR_FROM_PX ? 0 : craft.len * PAIR_APART
  const dx = Math.cos(at.heading) * off
  const dy = Math.sin(at.heading) * off
  drawLamp(fb, s, x + dx, y + dy, clock)
  if (off > 0) {
    drawLamp(fb, s, x - dx, y - dy, clock)
  }
}

function drawOne(fb: Framebuffer, s: GuardShip, place: number, v: GuardView, near: boolean): number {
  shipAt(place, s.foe, s.k, v.clock, at)
  const share = presence(s, v.clock)
  if (at.z > 0 !== near || share <= 0) {
    return 0
  }
  const x = v.at.x + v.at.r * at.x
  const y = v.at.y + v.at.r * at.y
  craft.family = sideFamily(v.seed, s.civ, s.hue, s.side)
  craft.len = warshipPx(v.zoom, v.at.r) * v.alpha * share
  craft.light = v.light
  const over = passOver(near ? v.disc : -1)
  marks.push({ key: `${s.civ}.${s.side}.${s.k}`, civ: s.civ, place, wreck: false, foe: s.foe, x, y, z: at.z, len: craft.len, cover: coverAt(x, y, craft.len) })
  const n = drawCraft(fb, craft, x, y, at.heading, over)
  if (craft.len >= LAMP_FROM_PX) {
    drawLamps(fb, s, x, y, v.clock)
  }
  passOver(-1)
  return n
}

/* Loose bits round a wreck, fewer as its last years go. */
function drawSpecks(fb: Framebuffer, seed: number, x: number, y: number, len: number, age: number, turn: number): number {
  const count = age < HALF ? SPECKS : Math.ceil(SPECKS * (1 - (age - HALF) / (1 - HALF)))
  let n = 0
  for (let k = 0; k < count; k++) {
    const h = hash32(seed, 40 + k)
    const a = TAU * (h * UNIT + turn)
    const far = len * SPECK_SPREAD * (0.5 + ((h >>> 9) & 255) / 255)
    n += putCraftPixel(fb, x + Math.cos(a) * far, y + Math.sin(a) * far, k % 2 === 0 ? C.slate : C.steel)
  }
  return n
}

function drawField(fb: Framebuffer, w: WreckField, place: number, v: GuardView, near: boolean): number {
  const seed = fieldSeed(place, w)
  const family = sideFamily(v.seed, w.civ, w.hue, w.side)
  const len = warshipPx(v.zoom, v.at.r) * v.alpha * presence({ came: w.came, left: Infinity }, v.clock)
  const years = v.year - w.year
  let n = 0
  for (let k = 0; k < w.most; k++) {
    const age = wreckAge(wreckLife(seed, k, w.most), years)
    if (age >= 1 || len < 1) {
      continue
    }
    wreckAt(seed, w.foe, k, w.most, v.clock, at)
    if (at.z > 0 !== near) {
      continue
    }
    const x = v.at.x + v.at.r * at.x
    const y = v.at.y + v.at.r * at.y
    const own = hash32(seed, k)
    passOver(near ? v.disc : -1)
    marks.push({ key: `${w.civ}.${w.side}.w${k}`, civ: w.civ, place, wreck: true, foe: w.foe, x, y, z: at.z, len, cover: coverAt(x, y, len) })
    if (len < WRECK_HULL_PX) {
      n += putCraftPixel(fb, x, y, C.slate)
    } else {
      const spin = v.clock / ((own & 1) === 0 ? TUMBLE_PERIOD : -TUMBLE_PERIOD) + own * UNIT
      const picture = wreckPicture(family, own % 8, len, TAU * spin, v.light, age)
      n += drawSpecks(fb, own, x, y, len, age, spin)
      const ox = Math.floor(x) - (picture?.half ?? 0)
      const oy = Math.floor(y) - (picture?.half ?? 0)
      for (let m = 0; picture !== null && m < picture.ink.length; m++) {
        n += putCraftPixel(fb, ox + picture.x[m], oy + picture.y[m], picture.ink[m])
      }
    }
    passOver(-1)
  }
  return n
}

/* Draws the half of a site beyond its world, or with `near` the half before it: the one goes under the stations, the other over them. Returns the pixels written. */
export function drawGuard(fb: Framebuffer, site: GuardSite, v: GuardView, near: boolean): number {
  const { x, y, r } = v.at
  const shown = shownOver(r)
  if (shown <= 0 || v.alpha <= 0) {
    return 0
  }
  const place = hash32(v.seed, v.sysId * SLOTS + site.slot)
  const room = near ? siteReach(site, place, v.year) : null
  if (room !== null) {
    discs.push({ x, y, r: r * (1 + (room.up - 1) * shown), side: r * (1 + (room.side - 1) * shown) })
  }
  let n = 0
  for (const w of site.wrecks) {
    n += drawField(fb, w, place, v, near)
  }
  for (const s of site.ships) {
    n += drawOne(fb, s, place, v, near)
  }
  return n
}
