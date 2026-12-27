import { hash, smooth, TAU, type RGB } from '../../../base/math'
import type { Screen } from '../../../base/screen'
import { shine } from '../../look/lights'
import { PRIZE_LIGHT } from '../../look/prizes'
import { inHollow, type Spot } from '../../plans/plan'
import { FED } from '../faultPlan'
import { GLOWS, LIGHTS, LIVES } from '../faults.constants'
import type { Faults } from '../faults'
import { paintUnease } from '../../unease/paintUnease'
import { crackAt } from './fixtures'
import { paintBeacon, paintTrail } from './trail'
import { bowOf, calmly, driveAt, glowOf, type Beat } from '../rhythm'

const WHITE: RGB = [255, 255, 255]

interface Eyes { t: number; calm: boolean; open: number }

/* It swells and sinks, slowly; for calm eyes it stays. */
const swells = ({ t, calm }: Eyes, own: number): number => (calm ? 0.7 : 0.6 + 0.4 * Math.sin(t * GLOWS.slow + own))

/* What shines of itself in the rooms of a dead station. */
export function paintFaults(s: Screen, X: number, Y: number, f: Faults, by: Eyes): void {
  const { open } = by
  const { holds } = f.broken.lock
  for (const { load, x, y } of f.cells.lies) {
    if (load !== 'cell') {
      s.glow(X + x, Y + y, 30, PRIZE_LIGHT[holds], open * 0.62 * swells(by, x), 6)
      twinkles(s, X + x, Y + y, by)
    } else if (inHollow(f.laid.plan, x, y)) {
      paintBeacon(s, X + x, Y + y, 1, open * (0.75 + 0.25 * swells(by, x)))
    }
  }
  if (f.lid === 0) {
    s.stroke(X + f.broken.lock.at.x, Y + f.broken.lock.at.y - 8, X + f.broken.lock.at.x, Y + f.broken.lock.at.y + 7, PRIZE_LIGHT[holds], 0.4 * open * swells(by, 2))
  }
  paintTrail(s, X, Y, f.cells.leads.way, f.cells.leads.a * open * (f.cells.askedS > 0 ? 1.5 : 1), by)
  for (const k of f.broken.faults) {
    if (f.mended(k)) {
      continue
    }
    if (FED.has(k.is)) {
      hungry(s, X + k.at.x, Y + k.at.y, open * (swells(by, k.at.x) * 0.55 + Math.min(0.45, f.cells.askedS)))
    } else if (k.is === 'air') {
      s.glow(X + k.at.x, Y + k.at.y, 22, GLOWS.sky, 0.4 * open * swells(by, 1), 5)
    }
    if (k.is === 'weight') {
      hums(s, X, Y, k.at, driveAt(f.t).hums, by)
    }
  }
  if (f.harms.beat !== null) {
    cable(s, X, Y, f, f.harms.beat.at.at, f.harms.beat.now, by)
  }
  closed(s, X, Y, f, open)
  if (f.torch.flame !== null) {
    const { x, y } = f.torch.flame
    s.ink(X + x, Y + y, WHITE, open)
    s.glow(X + x, Y + y, 9, GLOWS.arc, 0.9 * open, 4)
  }
  for (const life of f.lives) {
    life.dead.lamps.forEach(({ x, y }, k) => {
      const a = life.bright(k) * open
      s.ink(X + x, Y + y, LIVES.c, a)
      s.ink(X + x - 1, Y + y, LIVES.c, a)
      s.glow(X + x, Y + y, LIVES.glow, LIVES.c, 0.55 * a, 5)
    })
  }
  paintUnease(s, X, Y, f.unease, by)
  f.motes.paint(s, X, Y, open)
}

/* What his torch has closed of a crack or a cable, still warm. */
function closed(s: Screen, X: number, Y: number, f: Faults, open: number): void {
  for (const [fault, much] of f.torch.done) {
    const { is, at } = fault
    if (f.mended(fault)) {
      continue
    }
    const many = is === 'air' ? Math.round(much * 44) : 0
    for (let k = 0; k < many; k++) {
      const { x, y } = crackAt(k / 44)
      s.ink(Math.round(X + at.x + x), Math.round(Y + at.y + y), GLOWS.cable, 0.75 * open)
    }
    if (is === 'cable') {
      s.glow(X + at.x, Y + at.y, 4 + 7 * much, GLOWS.hungry, 0.7 * much * open, 5)
    }
  }
}

/* The shape of a cell where none is, and its light. */
function hungry(s: Screen, x: number, y: number, a: number): void {
  for (let j = -4; j < 4; j++) {
    for (let i = -2; i < 2; i++) {
      if (j === -4 || j === 3 || i === -2 || i === 1) {
        s.ink(x + i, y + j, GLOWS.cell, a)
      }
    }
  }
  s.glow(x, y, 13, GLOWS.cell, a * 0.8, 5)
}

/* One small light after another stands on what waits in the safe. */
function twinkles(s: Screen, x: number, y: number, { t, calm, open }: Eyes): void {
  for (let k = 0; k < 3; k++) {
    const f = calm ? 0.3 : t * 0.55 + k / 3
    const a = Math.sin((f % 1) * Math.PI) ** 2 * open
    const n = Math.floor(f) * 7 + k
    const [i, j] = [Math.round(x + (hash(n, 97) - 0.5) * 16), Math.round(y + (hash(n, 98) - 0.6) * 14)]
    s.ink(i, j, WHITE, a)
    for (const [p, q] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      s.ink(i + p, j + q, WHITE, a * 0.45)
    }
  }
}

/* The wheel gathers itself: a ring of light closes round it before the weight comes. */
function hums(s: Screen, X: number, Y: number, { x, y }: Spot, f: number, { open }: Eyes): void {
  if (f === 0) {
    return
  }
  s.glow(X + x, Y + y - 4, 34, GLOWS.hungry, 0.5 * f * open, 6)
  const many = Math.round(f * 24)
  for (let k = 0; k < many; k++) {
    const a = -Math.PI / 2 + (k / 24) * TAU
    s.ink(Math.round(X + x + Math.cos(a) * 14), Math.round(Y + y - 4 + Math.sin(a) * 14), GLOWS.cable, open)
  }
}

/* The bow of light between both ends of a cable, as it stands at one of its beats. */
const bowAt = (beat: number, k: number): number => (k === 0 || k === 9 ? 0 : (hash(beat * 11 + k, 95) - 0.5) * 9)

/* Its bare end glows before it spits; then a slow bow of light comes up between both ends and dies away again, and the walls see it. It goes from one form into the next and never leaps; for calm eyes it keeps one form and is dim. */
function cable(s: Screen, X: number, Y: number, { laid }: Faults, at: Spot, now: Beat, { t, calm, open }: Eyes): void {
  const seen = calm ? calmly(now) : { glow: glowOf(now), bow: bowOf(now) }
  const [a, bow] = [seen.glow * open, seen.bow * open]
  const [x, y] = [X + at.x, Y + at.y - 2]
  s.ink(x, y, GLOWS.cable, Math.min(1, a * 1.6))
  s.glow(x, y, 16, GLOWS.cable, a, 5)
  if (bow < 0.01) {
    return
  }
  shine(s, laid.rooms, X, Y, { x: at.x, y: at.y, r: LIGHTS.r, z: LIGHTS.z, c: LIGHTS.c, a: LIGHTS.a * bow }, null, laid.seen)
  const beat = calm ? 0 : t * LIGHTS.beats
  const f = smooth(0, 1, beat % 1)
  for (const [n, much] of calm ? [[0, bow]] : [[Math.floor(beat), bow * (1 - f)], [Math.floor(beat) + 1, bow * f]]) {
    for (let k = 0; k < 9; k++) {
      s.stroke(x + bowAt(n, k), y + k, x + bowAt(n, k + 1), y + k + 1, GLOWS.arc, much)
    }
  }
  s.glow(x, y + 5, 26, GLOWS.arc, 0.6 * bow, 6)
}
