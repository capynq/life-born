import { edgeInk, fillInk, lineInk } from '../render/civInk'
import { C } from '../render/palette'
import { CAGE_PX, PLATE_RING_GAP_PX } from '../render/swarmSize.constants'
import { LIFE, type Flight, type Pulse } from './civFx'
import type { CivMapBuilder, CivSceneInput, WorldRole } from './civMap'
import { LANE_OFF_PX, SHIP_TRAIL_MIN_PX, SHIP_TRAIL_SHARE } from './civTraffic.constants'
import { RULES } from './zoomLadder'

/* The civ scene's marks beside the ground (LB-124, LB-133): the trade links in view and ships at galaxy zoom, probe diamonds close in, the world rings and labels at system zoom, and the event pulses. Each writes into the builder's scene. */

const MAX_SHIP_PX = 2000
const STAR_RING_PX = 14
/* A world's ring clears the world inside it and is never smaller than this. */
const WORLD_RING_PX = 6
const WORLD_RING_GAP_PX = 4
const CROWN_REACH_PX = 6
const WORLD_REACH_PX = 400
const MARK_PX = 2

/* The trade links with an end in view or near it: the lanes TradeFlow lays. A link that spans half the box joins two images of its stars and is no lane. */
export function addRoutes(m: CivMapBuilder, input: CivSceneInput): void {
  const { routes, routeCount } = m.shapes
  const { camera } = input
  const widest = camera.period > 0 ? (camera.period * camera.zoom) / 2 : Infinity
  for (let k = 0; k < routeCount; k++) {
    const p = routes[2 * k]
    const q = routes[2 * k + 1]
    if ((m.onScreen(input, p, LANE_OFF_PX) || m.onScreen(input, q, LANE_OFF_PX)) && Math.abs(m.rowX[q] - m.rowX[p]) < widest && Math.abs(m.rowY[q] - m.rowY[p]) < widest) {
      m.drawn.push(k)
    }
  }
}

/* The people that holds a body, by its index in the view: its settled star, or the capital of a people with no settled star; -1 for none. */
export function civAt(m: CivMapBuilder, index: number): number {
  const b = m.book
  if (index < 0) {
    return -1
  }
  for (let r = 0; r < b.count; r++) {
    if (!b.isMark(r) && b.indexOfRow(r) === index) {
      return b.civ[r]
    }
  }
  for (const info of b.civs.values()) {
    if (b.indexOfSys.get(b.capitalSysOf(info)) === index) {
      return info.id
    }
  }
  return -1
}

export function addShips(m: CivMapBuilder, input: CivSceneInput): void {
  for (const f of m.fx.flights.values()) {
    const hue = m.book.civs.has(f.civ) && m.inView.has(f.civ) ? m.hues.hueOf(f.civ) : -1
    const a = hue < 0 ? null : m.screen(input, f.from, MAX_SHIP_PX)
    const z = hue < 0 ? null : m.screen(input, f.to, MAX_SHIP_PX)
    if (a !== null && z !== null) {
      addShip(m, input, f, a, z, hue)
    }
  }
}

function addShip(m: CivMapBuilder, input: CivSceneInput, f: Flight, a: { x: number; y: number }, z: { x: number; y: number }, hue: number): void {
  if (m.fx.clock.year < f.launch) {
    return
  }
  const u = m.fx.progress(f, m.fx.clock.year)
  const x = a.x + (z.x - a.x) * u
  const y = a.y + (z.y - a.y) * u
  if (x < 0 || y < 0 || x > input.camera.viewW || y > input.camera.viewH) {
    return
  }
  if (f.probe) {
    m.scene.dots.push(x, y, edgeInk(hue), 1)
    return
  }
  const path = Math.hypot(z.x - a.x, z.y - a.y)
  const trail = Math.min(u * path, Math.max(SHIP_TRAIL_MIN_PX, SHIP_TRAIL_SHARE * path))
  const back = path > 0 ? u - trail / path : 0
  m.scene.ships.push(x, y, a.x + (z.x - a.x) * back, a.y + (z.y - a.y) * back, edgeInk(hue))
}

/* The stars the chosen people's probes reached and nobody of theirs settled: a small diamond each. With no people chosen there are none. */
export function addMarks(m: CivMapBuilder, input: CivSceneInput): void {
  const b = m.book
  const { chosen } = m.scene.glass
  const newest = new Map<number, number>()
  if (chosen < 0) {
    return
  }
  for (let r = 0; r < b.count; r++) {
    if (b.isMark(r) && b.civ[r] === chosen && m.hues.hueOf(chosen) >= 0) {
      const held = newest.get(b.sys[r])
      if (held === undefined || b.since[r] > b.since[held]) {
        newest.set(b.sys[r], r)
      }
    }
  }
  for (const r of newest.values()) {
    if (m.onScreen(input, r, 4)) {
      m.scene.diamonds.push(m.rowX[r], m.rowY[r], MARK_PX, lineInk(m.hues.hueOf(chosen)), 1, 0, 1)
    }
  }
  for (const f of m.fx.fades) {
    const hue = f.civ === chosen ? m.hues.hueOf(f.civ) : -1
    const p = hue < 0 || newest.has(f.sys) ? null : m.screen(input, f.sys, 4)
    if (p !== null) {
      m.scene.diamonds.push(p.x, p.y, MARK_PX, lineInk(hue), (1 - (input.at - f.born) / LIFE.markFade), 0, 1)
    }
  }
}

/* System zoom: the capital, the home world and each colony world on screen take a ring in their civ's edge ink, and a label. */
export function addWorlds(m: CivMapBuilder, input: CivSceneInput): void {
  const b = m.book
  const worldAt = input.worldAt
  if (worldAt === undefined) {
    return
  }
  const alpha = RULES.systemMarks.alpha(input)
  const done = new Set<string>()
  const mark = (civ: number, index: number, host: number, slot: number, role: WorldRole): void => {
    const hue = m.hues.hueOf(civ)
    const key = `${host}:${slot}`
    if (hue < 0 || index < 0 || host < 0 || slot < 0 || done.has(key)) {
      return
    }
    const p = worldAt(index, slot)
    if (p === null || p.x < -10 || p.y < -10 || p.x > input.camera.viewW + 10 || p.y > input.camera.viewH + 10) {
      return
    }
    done.add(key)
    const ring = Math.max(WORLD_RING_PX, Math.round(p.r + WORLD_RING_GAP_PX))
    m.scene.rings.push(p.x, p.y, ring, edgeInk(hue), alpha)
    if (role === 'capital') {
      m.scene.rings.push(p.x, p.y, ring + 2, edgeInk(hue), alpha * 0.6)
      m.scene.crowns.push(p.x, p.y - ring + 1, alpha)
    }
    m.worlds.push({ key: `w${key}:${role}`, civ, x: p.x, y: p.y, r: ring + (role === 'capital' ? CROWN_REACH_PX : 1), role })
  }
  const indexOfHost = (host: number): number => (host < 0 ? -1 : (b.indexOfSys.get(b.sysOfHost(host)) ?? -1))
  for (const info of b.civs.values()) {
    if (info.seatSlot < 0) {
      starCapital(m, input, info.id, indexOfHost(info.seatHost), info.seatHost, alpha)
    }
    mark(info.id, indexOfHost(info.seatHost), info.seatHost, info.seatSlot, 'capital')
    if (info.lostAt < 0 || info.lostHost !== info.homeHost) {
      mark(info.id, indexOfHost(info.homeHost), info.homeHost, info.slot, 'home')
    }
  }
  for (let r = 0; r < b.count; r++) {
    if (!b.isMark(r) && b.colony[r] >= 0 && m.onScreen(input, r, WORLD_REACH_PX)) {
      mark(b.civ[r], b.indexOfRow(r), b.host[r], b.colony[r], 'colony')
    }
  }
}

/* A civ whose seat is a star (a breakaway, which has no home world): the crown and a double ring go round the star itself, and fade as its plates grow past their size in the system view. */
function starCapital(m: CivMapBuilder, input: CivSceneInput, civ: number, index: number, host: number, alpha: number): void {
  const hue = m.hues.hueOf(civ)
  if (hue < 0 || index < 0 || index >= input.view.count) {
    return
  }
  const x = input.camera.worldToScreenX(input.view.x[index])
  const y = input.camera.worldToScreenY(input.view.y[index])
  if (x < -10 || y < -10 || x > input.camera.viewW + 10 || y > input.camera.viewH + 10) {
    return
  }
  const plates = m.platesOf(input, m.book.sysOfHost(host))
  const shown = alpha * Math.max(0, 1 - Math.max(0, plates - CAGE_PX[1]) / CAGE_PX[1])
  if (shown <= 0) {
    return
  }
  const r = Math.max(STAR_RING_PX, plates + PLATE_RING_GAP_PX)
  m.scene.rings.push(x, y, r, edgeInk(hue), shown, x, y, r + 2, edgeInk(hue), shown * 0.6)
  m.scene.crowns.push(x, y - r + 3, shown)
  m.worlds.push({ key: `w${host}:star`, civ, x, y, r: r + CROWN_REACH_PX, role: 'capital' })
}

function pulseSys(m: CivMapBuilder, p: Pulse): number {
  if (p.sys >= 0) {
    return p.sys
  }
  const info = m.book.civs.get(p.civ)
  return info === undefined ? -1 : m.book.capitalSysOf(info)
}

export function addPulses(m: CivMapBuilder, input: CivSceneInput): void {
  const k = RULES.farView.shown(input) ? 0.6 : 1
  for (const p of m.fx.pulses) {
    const hue = m.inView.has(p.civ) ? m.hues.hueOf(p.civ) : -1
    const at = hue < 0 ? null : m.screen(input, pulseSys(m, p), 12)
    if (at === null || (k < 1 && (p.kind === 'settle' || p.kind === 'lose'))) {
      continue
    }
    const big = p.kind === 'found' || p.kind === 'split' || p.kind === 'meet'
    const u = (input.at - p.born) / (big ? LIFE.found : LIFE.pulse)
    const fade = 1 - u
    const rings = m.scene.rings
    if (p.kind === 'settle') {
      rings.push(at.x, at.y, 1.5 + 6 * u, edgeInk(hue), fade * 0.9)
    } else if (p.kind === 'lose') {
      rings.push(at.x, at.y, 6 - 4.5 * u, C.slate, fade * 0.7)
    } else if (p.kind === 'found') {
      rings.push(at.x, at.y, k * (3 + 16 * u), edgeInk(hue), fade * 0.9, at.x, at.y, k * (3 + 10 * u), fillInk(hue), fade * 0.9)
    } else if (p.kind === 'split') {
      rings.push(at.x, at.y, k * (3 + 12 * u), C.mist, fade * 0.8, at.x, at.y, k * (2 + 7 * u), edgeInk(hue), fade)
    } else {
      rings.push(at.x, at.y, k * (4 + 10 * u), C.mist, fade * 0.8)
    }
  }
}
