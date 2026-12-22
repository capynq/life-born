import { PATTERN } from '../systems/civ/patterns'
import { Flag, Kind } from '../sim/bodies'
import { over } from '../render/glass/ease'
import { HELD, roomFor, type HeldStars } from '../render/glass/held'
import { HELD_MARGIN_PX, REACH_PX, REACH_WORLD, REACH_ZOOM } from '../render/glass/glass.constants'
import { giantCorePx, starCorePx } from '../render/stars'
import { LIFE } from './civFx'
import type { CivMapBuilder, CivSceneInput } from './civMap'

/* The scene's held stars (LB-133): every settled star near the view, each people's in one run, with the disc it is drawn with, and the home of a people that has settled none, then the stars of peoples that ended, whose ground shrinks away. */

/* The ground's reach round a held star, in pixels: none from afar, and none inside a system. */
export function reachAt(zoom: number, system: number): number {
  return Math.min(REACH_PX[1], Math.max(REACH_PX[0], REACH_WORLD * zoom)) * over(REACH_ZOOM, zoom) * (1 - system)
}

/* The radius a body's own disc is drawn with. */
function discPx(input: CivSceneInput, index: number): number {
  const { view, camera } = input
  const kind = view.kind[index]
  if (kind !== Kind.Star && kind !== Kind.Planet) {
    return 1
  }
  const size = Math.max(1, view.radius[index] * camera.zoom)
  return ((view.flags?.[index] ?? 0) & Flag.Giant) !== 0 ? giantCorePx(size, 1) : starCorePx(size)
}

export function fillHeld(m: CivMapBuilder, input: CivSceneInput): HeldStars {
  const { book, fx, shapes } = m
  const s = roomFor(m.scene.held, book.count + book.civs.size + fx.embers.length)
  let n = 0
  const put = (index: number, x: number, y: number, civ: number, sys: number, flags: number, grown: number): void => {
    const plated = m.plated.has(sys)
    const plate = plated ? (input.plateAt?.(index) ?? 0) : 0
    s.x[n] = x
    s.y[n] = y
    s.plate[n] = plate
    s.core[n] = plate > 0 ? plate : discPx(input, index)
    s.grown[n] = grown
    s.civ[n] = civ
    s.id[n] = input.view.id?.[index] ?? index
    s.hue[n] = m.hues.hueOf(civ)
    s.tone[n] = m.hues.patternOf(civ)
    s.flags[n] = flags
    n++
  }
  for (const shape of shapes.shapes) {
    const info = book.civs.get(shape.civ)
    if (info === undefined || m.hues.hueOf(shape.civ) < 0) {
      continue
    }
    const war = info.pattern === PATTERN.civilWar ? HELD.war : 0
    const capitalSys = book.capitalSysOf(info)
    let crowned = false
    for (let k = shape.from; k < shape.to; k++) {
      const r = shapes.order[k]
      if (!m.onScreen(input, r, HELD_MARGIN_PX)) {
        continue
      }
      const capital = book.sys[r] === capitalSys
      crowned ||= capital
      put(book.indexOfRow(r), m.rowX[r], m.rowY[r], shape.civ, book.sys[r], war | (capital ? HELD.capital : 0) | ((book.flags[r] & 2) !== 0 ? HELD.rebel : 0), fx.fadeInOf(book.sys[r], shape.civ, input.at))
    }
    const at = crowned ? null : m.screen(input, capitalSys, HELD_MARGIN_PX)
    const index = book.indexOfSys.get(capitalSys)
    if (at !== null && index !== undefined) {
      /* On a star that another people settled, that people holds the ground and this one has its mark alone. */
      put(index, at.x, at.y, shape.civ, capitalSys, war | HELD.capital, shapes.settled.has(capitalSys) ? 0 : 1)
    }
  }
  for (const e of [...fx.embers].sort((p, q) => p.civ - q.civ)) {
    const at = m.screen(input, e.sys, HELD_MARGIN_PX)
    const index = book.indexOfSys.get(e.sys)
    if (at !== null && index !== undefined) {
      put(index, at.x, at.y, e.civ, e.sys, HELD.ended, Math.sqrt(Math.max(0, 1 - (input.at - e.born) / LIFE.ember)))
    }
  }
  s.n = n
  return s
}
