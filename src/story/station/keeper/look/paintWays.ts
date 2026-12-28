import { hash, mix, type RGB } from '../../../base/math'
import type { Screen } from '../../../base/screen'
import { STAFF, VOLT } from '../../../rod/rod.constants'
import { LIGHT, SHADE } from '../../ball/ball.constants'
import { BRASS, FRAME, PLATE, SEAM } from '../../look/look.constants'
import { inHollow, type Spot } from '../../plans/plan'
import type { Keeper } from '../keeper'
import type { Bottle } from '../ways/bottle'
import type { Ways } from '../ways/ways'
import { BREAKER, GLASS, LAMPS, SPARK, THROWN } from '../ways/ways.constants'

const { cos, floor, hypot, max, min, round, sin } = Math

/* The breaker on its wall, behind all that stands there: its lever is up and one lamp green, or it is down and that is red. */
export function paintBreaker(s: Screen, X: number, Y: number, { home, ways, t, at: { calm } }: Keeper, open: number): void {
  const [x, y] = [X + home.breaker, Y + home.floor - BREAKER.high]
  const power = ways?.power ?? 1
  for (let j = -6; j <= 6; j++) {
    for (let i = -4; i <= 4; i++) {
      const edge = Math.abs(i) === 4 || Math.abs(j) === 6
      s.ink(x + i, y + j, edge ? (j < 0 || i < 0 ? PLATE[2] : FRAME[1]) : Math.abs(i) < 2 && Math.abs(j) < 4 ? SEAM : FRAME[2], 0.85 * open)
    }
  }
  /* A pipe from it up the wall. */
  for (let j = 7; j < 14; j++) {
    s.ink(x, y - j, FRAME[1], 0.7 * open)
  }
  const way = mix(1, -1, power)
  s.stroke(x, y, x + 4, y + round(way * 4), BRASS[3], open)
  s.stroke(x, y + 1, x + 4, y + 1 + round(way * 4), BRASS[1], open)
  s.ink(x + 5, y + round(way * 4), LAMPS.off, open)
  const on = power > 0.5
  const a = on || calm ? 0.8 : 0.7 + 0.3 * sin(t * 2)
  s.ink(x - 2, y + (on ? -4 : 4), on ? LAMPS.on : LAMPS.off, open)
  s.ink(x - 1, y + (on ? -4 : 4), on ? LAMPS.on : LAMPS.off, open)
  s.glow(x - 1, y + (on ? -4 : 4), on ? 7 : 16, on ? LAMPS.on : LAMPS.off, (on ? 0.35 : 0.7) * a * open, 4)
}

/* Green glass, cell by cell along its neck. */
export function paintBottle(s: Screen, X: number, Y: number, { x, y, turn }: Spot & { turn: number }, a: number, t: number): void {
  const [c, n] = [cos(turn), sin(turn)]
  for (let j = -4; j <= 4; j++) {
    for (let i = -4; i <= 4; i++) {
      /* `u` across it, `v` along it, less than 0 towards its neck. */
      const [u, v] = [i * c + j * n, -i * n + j * c]
      const wide = v < -1.4 ? 0.6 : 1.7
      if (Math.abs(u) <= wide && v >= -4.2 && v <= 3.2) {
        s.ink(X + floor(x) + i, Y + floor(y) + j, v < -3.4 ? GLASS.cork : u < -0.6 ? GLASS.rim : v > 2.2 ? GLASS.deep : GLASS.own, a)
      }
    }
  }
  const shines = 0.55 + 0.45 * sin(t * 1.6)
  s.ink(X + floor(x), Y + floor(y), GLASS.glint, a * shines)
  s.glow(X + floor(x), Y + floor(y), 6, GLASS.rim, 0.4 * a * shines, 3)
}

/* The way it would go from his hand. */
function aim(s: Screen, X: number, Y: number, bottle: Bottle, { to, of }: { to: Spot; of: Keeper }, open: number): void {
  const v = bottle.goes(to)
  const { falls } = bottle
  for (let k = 1; k <= THROWN.dots; k++) {
    const t = k * THROWN.apart
    const [x, y] = [round(bottle.x + v.x * t), round(bottle.y + v.y * t + (falls * t * t) / 2)]
    if (!inHollow(of.at.plan, x, y)) {
      return
    }
    const a = open * (1 - (0.7 * k) / THROWN.dots)
    s.disc(X + x, Y + y, 2.1, SHADE, 0.7 * a)
    s.disc(X + x, Y + y, 1.1, LIGHT, a)
  }
}

/* His rod in his hand; its tip is as bright as what is in it. */
function staff(s: Screen, X: number, Y: number, of: Keeper, { charge, fizz }: Ways, open: number): void {
  const { at: { walker, calm }, t, mind } = of
  const { x, y } = walker.middle
  const by = mind.x < x ? -1 : 1
  const [x0, y0] = [X + floor(x) + by * 2, Y + floor(y) + 4]
  const [x1, y1] = [x0 + by * 7, y0 - 8]
  s.stroke(x0, y0 + 1, x1, y1 + 1, STAFF.shade, open)
  s.stroke(x0, y0, x1, y1, STAFF.wood, open)
  s.stroke(x1 - by * 3, y1 + 3, x1, y1, charge < 1 ? STAFF.dull : STAFF.coil, open)
  const tip: RGB = charge < 1 ? VOLT.dim : VOLT.core
  s.ink(x1 + by, y1 - 1, tip, open)
  s.ink(x1, y1 - 1, tip, 0.7 * open)
  const full = charge < 1 ? charge * 0.25 : calm ? 0.75 : 0.7 + 0.15 * sin(t * 3)
  s.glow(x1 + by, y1 - 1, 4 + round(6 * full), VOLT.own, full * open, 4)
  if (fizz > 0) {
    const far = (1 - fizz) * 6
    for (const a of [-2.2, -1.2, -0.3]) {
      s.ink(x1 + by + round(cos(a) * far * by), y1 - 1 + round(sin(a) * far), VOLT.own, fizz * open)
    }
  }
}

/* A bolt from his rod into its shell: for calm eyes it comes and goes softly. */
function bolt(s: Screen, X: number, Y: number, of: Keeper, ways: Ways, open: number): void {
  const { mind: { shoulder }, at: { calm } } = of
  const left = ways.bolt(calm)
  if (left <= 0) {
    return
  }
  const a = open * (calm ? sin(left * Math.PI) * 0.55 : left)
  const { from } = ways
  const [dx, dy] = [shoulder.x - from.x, shoulder.y - from.y]
  const far = max(1, hypot(dx, dy))
  const turns = calm ? 0 : floor(ways.boltS * 14)
  let was = from
  for (let k = 1; k <= SPARK.bends; k++) {
    const f = k / SPARK.bends
    const off = k === SPARK.bends ? 0 : (hash(k + turns * 17, 4170) - 0.5) * 2 * SPARK.wide
    const at = { x: from.x + dx * f - (dy / far) * off, y: from.y + dy * f + (dx / far) * off }
    const line = [round(X + was.x), round(Y + was.y), round(X + at.x), round(Y + at.y)] as const
    s.stroke(line[0], line[1] + 1, line[2], line[3] + 1, VOLT.rim, 0.8 * a)
    s.stroke(...line, VOLT.core, a)
    s.glow(line[2], line[3], 9, VOLT.own, 0.35 * a, 4)
    was = at
  }
}

/* What still runs over its shell. */
function crackles(s: Screen, X: number, Y: number, of: Keeper, { boltS }: Ways, open: number): void {
  const { mind, home, at: { calm } } = of
  const a = open * min(1, (SPARK.sparksS - boltS) * 1.5)
  const step = calm ? 0 : floor(boltS * 9)
  for (let k = 0; k < SPARK.long; k++) {
    const [u, v] = [hash(k + step * 31, 4171), hash(k + step * 31, 4172)]
    const [x, y] = [round(X + mind.x + (u - 0.5) * 17), round(Y + home.floor - 3 - v * 20)]
    s.ink(x, y, k % 3 === 0 ? VOLT.core : VOLT.own, a)
    s.ink(x + (k % 2 === 0 ? 1 : -1), y + 1, VOLT.rim, a)
  }
}

/* Over all: the bottle, wherever it is, where it would go, and what his rod does. `hand`: where the old one holds it. */
export function paintWays(s: Screen, X: number, Y: number, of: Keeper, open: number, hand: Spot | null): void {
  const { ways, t, at: { calm } } = of
  if (ways === null) {
    return
  }
  const { bottle } = ways
  if (bottle.his) {
    aim(s, X, Y, bottle, { to: ways.to, of }, open)
  }
  if (!bottle.gone) {
    const at = bottle.held && hand !== null ? { ...hand, turn: 0.3 } : bottle
    paintBottle(s, X, Y, at, open, calm ? 0.5 : t)
  }
  if (ways.rod && !bottle.his && of.hiding.at === null) {
    staff(s, X, Y, of, ways, open)
  }
  bolt(s, X, Y, of, ways, open)
  if (ways.crackles) {
    crackles(s, X, Y, of, ways, open)
  }
}
