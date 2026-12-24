import { hash32 } from '../../sim/rng'
import { coverAt, passOver, type Cover } from '../craftDiscs'
import { drawCraft, type Craft } from '../craftDraw'
import type { End } from '../craftWay'
import type { Framebuffer } from '../framebuffer'
import { presence } from '../guard/guardSize'
import { familyOf, type Family } from '../ships/family'
import { cutPieces, cutsBegin, putPieces, Shelf, stepOf, type Picture } from '../ships/polyPicture'
import { shipPx } from '../ships/shipSize'
import { PURPOSE, TURNS } from '../ships/ships.constants'
import { SLOTS } from '../stations/stations.constants'
import { shownOver } from '../stations/stationSize'
import type { TagDisc } from '../systemTag'
import { hullPicture } from '../yards/hullPicture'
import { coldPicture } from './coldPicture'
import { ODD_HULLS, type OddKey } from './oddHulls'
import type { SightSite } from './sightRule'
import { COURSES, FLAT, FLEET_BURN, LAMP_GLOW, LAMP_PERIOD, LEAST_PX, LENGTHS, PICTURES_KEPT, RANK_BACK, RANK_OUT, SHAPED_FROM_PX, SIGHT, SUNS, TRACK_STEPS, TUMBLE_PERIOD, WORLD_SHARES } from './sights.constants'

/* A rare sight round its world (LB-143, step 10), drawn with the craft of its system. */

export interface SightView {
  /* The universe's seed. */
  seed: number
  sysId: number
  at: End
  disc: number
  light: number
  zoom: number
  alpha: number
  /* The seconds the stations go by. */
  clock: number
}

/* A hull of the last draws, for tests and lab sheets. */
export interface SightMark {
  kind: number
  /* Whose it is or was, its system, and its number in its fleet. */
  civ: number
  sysId: number
  k: number
  x: number
  y: number
  z: number
  len: number
  cover: Cover
}

const TAU = 2 * Math.PI
const UNIT = 1 / 4294967296
const DEEP = Math.sqrt(1 - FLAT * FLAT)
const marks: SightMark[] = []
const discs: TagDisc[] = []
const pictures = new Shelf(PICTURES_KEPT)
const craft: Craft = { purpose: PURPOSE.liner, family: familyOf(0, 0, 0), len: 0, light: 0, burn: FLEET_BURN }
const lead = { x: 0, y: 0, z: 0, heading: 0 }

export const sightMarks = (): readonly SightMark[] => marks

/* The way of each sight drawn last, for the names beside it. */
export const sightDiscs = (): readonly TagDisc[] => discs

export function clearSights(): void {
  marks.length = 0
  discs.length = 0
  cutsBegin()
}

/* Everything kept is let go, as when the universe changes. */
export function forgetSights(): void {
  clearSights()
  pictures.clear()
}

/* The drawn length of a ship of a sight over a world drawn `r` in radius: it grows with all craft, never outgrows its world and never falls on the way in. */
export const sightPx = (kind: number, zoom: number, r: number): number => Math.min(shipPx(kind === SIGHT.odd ? PURPOSE.colony : PURPOSE.liner, zoom) * LENGTHS[kind], r * WORLD_SHARES[kind]) * shownOver(r)

/* Sets `lead` to where the first ship is at angle `a` of its round, in world radii, z toward the viewer. */
function course(kind: number, a: number): void {
  const { reach, roll, period } = COURSES[kind]
  const c = Math.cos(roll)
  const s = Math.sin(roll)
  const x = Math.cos(a)
  const y = Math.sin(a) * FLAT
  const way = Math.sign(period)
  const dx = -Math.sin(a) * way
  const dy = Math.cos(a) * FLAT * way
  lead.x = reach * (x * c - y * s)
  lead.y = reach * (x * s + y * c)
  lead.z = reach * Math.sin(a) * DEEP
  lead.heading = Math.atan2(dx * s + dy * c, dx * c - dy * s)
}

function mark({ kind, civ }: SightSite, sysId: number, k: number, x: number, y: number, len: number): void {
  marks.push({ kind, civ, sysId, k, x, y, z: lead.z, len, cover: coverAt(x, y, len) })
}

const rankOf = (k: number): number => Math.ceil(k / 2)

const behind = (k: number): number => -rankOf(k) * RANK_BACK
const beside = (k: number): number => rankOf(k) * RANK_OUT * (k % 2 === 0 ? 1 : -1)

/* The way of a sight round its world, `r` in radius, its ships `len` long: a chain of discs a name goes clear of where it can. Its world's own reach stays as it is, so the name stays near, and one with no such place has the ships pass behind it. */
function layTrack({ kind, ships }: SightSite, x: number, y: number, r: number, len: number): void {
  const ranks = rankOf(ships - 1)
  const back = (-ranks * RANK_BACK * len) / 2
  const reach = Math.hypot(back, ranks * RANK_OUT * len) + len / 2
  for (let step = 0; step < TRACK_STEPS; step++) {
    course(kind, (TAU * step) / TRACK_STEPS)
    discs.push({ x: x + r * lead.x + back * Math.cos(lead.heading), y: y + r * lead.y + back * Math.sin(lead.heading), r: reach, soft: true })
  }
}

const lookOf = (f: Family): string => `${f.body}.${f.fin}.${f.mark}.${f.engines}.${f.metal}.${f.hue}`

/* A famous people's own hull; `len`, heading and light come in steps, as a sprite's do. */
function oddPicture(f: Family, odd: OddKey, length: number, heading: number, light: number): Picture {
  const len = Math.round(length)
  const turn = stepOf(heading, TURNS)
  const sun = stepOf(light, SUNS)
  return pictures.get(`${odd}|${f.metal}.${f.hue}|${len}`, `${turn}|${sun}`, () => cutPieces(ODD_HULLS[odd], len, turn, sun, SUNS, f))
}

function lostPicture(f: Family, odd: OddKey | null, civ: number, length: number, heading: number, light: number): Picture {
  const len = Math.round(length)
  return pictures.get(`cold|${civ}|${odd ?? lookOf(f)}|${len}`, `${stepOf(heading, TURNS)}|${stepOf(light, SUNS)}`, () => {
    const whole = odd === null ? hullPicture(f, PURPOSE.liner, len, heading, light, 1) : oddPicture(f, odd, len, heading, light)
    return coldPicture(whole, civ, len, heading)
  })
}

function drawFleet(fb: Framebuffer, site: SightSite, v: SightView, x: number, y: number, len: number, over: boolean): number {
  const hx = Math.cos(lead.heading)
  const hy = Math.sin(lead.heading)
  craft.len = len
  craft.light = v.light
  let n = 0
  for (let k = site.ships - 1; k >= 0; k--) {
    const back = behind(k) * len
    const out = beside(k) * len
    const sx = x + back * hx - out * hy
    const sy = y + back * hy + out * hx
    mark(site, v.sysId, k, sx, sy, len)
    n += drawCraft(fb, craft, sx, sy, lead.heading, over)
  }
  return n
}

/* Draws a sight if it is on this side of its world now: beyond it, or with `near` before it. Returns the pixels written. */
export function drawSight(fb: Framebuffer, site: SightSite, v: SightView, near: boolean): number {
  const { x, y, r } = v.at
  const share = presence(site, v.clock) * v.alpha
  const len = sightPx(site.kind, v.zoom, r) * share
  if (len < LEAST_PX) {
    return 0
  }
  const place = hash32(v.seed, v.sysId * SLOTS + site.slot)
  if (near) {
    layTrack(site, x, y, r, len)
  }
  course(site.kind, TAU * (v.clock / COURSES[site.kind].period + hash32(place, 21) * UNIT))
  if (lead.z > 0 !== near) {
    return 0
  }
  const sx = x + r * lead.x
  const sy = y + r * lead.y
  craft.family = familyOf(v.seed, site.civ, site.hue)
  const over = passOver(near ? v.disc : -1)
  let n = 0
  if (site.kind === SIGHT.fleet) {
    n = drawFleet(fb, site, v, sx, sy, len, over)
  } else {
    mark(site, v.sysId, 0, sx, sy, len)
    if (site.kind === SIGHT.derelict) {
      n = putPieces(fb, lostPicture(craft.family, site.odd, site.civ, len, TAU * (v.clock / TUMBLE_PERIOD + place * UNIT), v.light), sx, sy)
    } else if (site.odd !== null && len >= SHAPED_FROM_PX) {
      n = putPieces(fb, oddPicture(craft.family, site.odd, len, lead.heading, v.light), sx, sy, LAMP_GLOW * (0.7 + 0.3 * Math.sin((TAU * v.clock) / LAMP_PERIOD)))
    } else {
      craft.len = len
      craft.light = v.light
      n = drawCraft(fb, craft, sx, sy, lead.heading, over)
    }
  }
  passOver(-1)
  return n
}
