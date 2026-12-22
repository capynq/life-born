import { PATTERN } from '../systems/civ/patterns'
import { edgeInk, fillInk, routeInk } from '../render/civInk'
import { C } from '../render/palette'
import { CAGE_PX, PLATE_RING_GAP_PX } from '../render/swarmSize.constants'
import { platesBoundPx } from '../render/swarmSize'
import { LIFE, type Flight, type Pulse } from './civFx'
import type { CivMapBuilder, CivSceneInput, WorldRole } from './civMap'
import { SHIP_TRAIL_MIN_PX, SHIP_TRAIL_SHARE } from './civTraffic.constants'
import { RULES } from './zoomLadder'

/* The civ scene's marks beside the regions (LB-124 map A): trade routes and ships at galaxy zoom, probe diamonds close in, the world rings and labels at system zoom, and the event pulses. Each writes into the builder's scene. */

const TRADE_REACH_PX = 70
const MAX_SHIP_PX = 2000
const STAR_RING_PX = 14
const WORLD_RING_PX = 6
const WORLD_REACH_PX = 400
const MARK_ALPHA = 0.55

/* Trade routes as dashed lines in the route ink; the selected light's civ draws solid. TradeFlow then sets each line's spacing by its lane's level. */
export function addRoutes(m: CivMapBuilder, input: CivSceneInput): void {
  const b = m.book
  const { routes, routeCount } = m.shapes
  const selectedCiv = civAt(m, input.selected)
  for (let k = 0; k < routeCount; k++) {
    const p = routes[2 * k]
    const q = routes[2 * k + 1]
    const hue = m.hues.hueOf(b.civ[p])
    if (hue < 0 || !m.onScreen(input, p, TRADE_REACH_PX) || !m.onScreen(input, q, TRADE_REACH_PX)) {
      continue
    }
    if (Math.abs(m.rowX[q] - m.rowX[p]) + Math.abs(m.rowY[q] - m.rowY[p]) > 2 * TRADE_REACH_PX) {
      continue
    }
    const chosen = b.civ[p] === selectedCiv
    const boom = b.civs.get(b.civ[p])?.pattern === PATTERN.tradeBoom
    m.drawn.push(k)
    m.scene.lines.push(m.rowX[p], m.rowY[p], m.rowX[q], m.rowY[q], routeInk(hue), chosen || boom ? 0.95 : 0.7, chosen ? 1 : 2)
  }
}

function civAt(m: CivMapBuilder, index: number): number {
  const b = m.book
  if (index < 0) {
    return -1
  }
  for (let r = 0; r < b.count; r++) {
    if (!b.isMark(r) && b.indexOfRow(r) === index) {
      return b.civ[r]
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

/* Probe marks: one diamond per light (its newest maker), only close in. */
export function addMarks(m: CivMapBuilder, input: CivSceneInput): void {
  const b = m.book
  const newest = new Map<number, number>()
  for (let r = 0; r < b.count; r++) {
    if (b.isMark(r) && m.hues.hueOf(b.civ[r]) >= 0) {
      const held = newest.get(b.sys[r])
      if (held === undefined || b.since[r] > b.since[held]) {
        newest.set(b.sys[r], r)
      }
    }
  }
  for (const r of newest.values()) {
    if (m.onScreen(input, r, 4)) {
      m.scene.diamonds.push(m.rowX[r], m.rowY[r], 3, edgeInk(m.hues.hueOf(b.civ[r])), MARK_ALPHA, 0, 1)
    }
  }
  for (const f of m.fx.fades) {
    const hue = m.hues.hueOf(f.civ)
    const p = hue < 0 || newest.has(f.sys) ? null : m.screen(input, f.sys, 4)
    if (p !== null) {
      m.scene.diamonds.push(p.x, p.y, 3, edgeInk(hue), MARK_ALPHA * (1 - (input.at - f.born) / LIFE.markFade), 0, 1)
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
  const reach = platesBoundPx(input.camera.zoom)
  for (const sys of m.plated) {
    const at = m.screen(input, sys, reach)
    const r = at === null ? 0 : m.platesOf(input, sys)
    if (at !== null && r > 0) {
      m.plateDiscs.push({ x: at.x, y: at.y, r })
    }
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
    m.scene.rings.push(p.x, p.y, WORLD_RING_PX, edgeInk(hue), alpha)
    if (role === 'capital') {
      m.scene.rings.push(p.x, p.y, WORLD_RING_PX + 2, edgeInk(hue), alpha * 0.6)
      m.scene.crowns.push(p.x, p.y - WORLD_RING_PX + 3, alpha)
    }
    m.worlds.push({ civ, x: p.x, y: p.y, role })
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
  m.worlds.push({ civ, x, y: y - r + 2, role: 'capital' })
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
