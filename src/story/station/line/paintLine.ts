import { clamp, TAU, type RGB } from '../../base/math'
import type { Screen } from '../../base/screen'
import { between } from '../../base/tint'
import { paintBeyond } from '../../flight/point/paintBeyond'
import { ringOf } from '../../land/near/rings'
import { INK, SEEN } from '../../line/line.constants'
import type { Spot } from '../plans/plan'
import { layLoose, laySprite, spriteOf } from '../view/sprites'
import type { Ringed } from './aim'
import { FIND } from './line.constants'
import type { StationLine } from './stationLine'

/* The ring on what the hook would take, the hook, and the reel at his hip; from afar each floating thing is one dot of its colour. */
const RING = { r: 7, off: 4, turns: 0.6, arcs: 4, gap: 0.62, phases: 32, a: 0.95 } as const
const HOOK = { shaft: 5, barb: 4, wide: 0.75 } as const
const REEL = { side: 4, down: 2, core: 1.4, dim: 0.4 } as const
/* Its rim, round from the top: a wheel of rope, no cell of it by itself. */
const RIM = [[0, -2], [1, -2], [2, -1], [2, 0], [2, 1], [1, 2], [0, 2], [-1, 2], [-2, 1], [-2, 0], [-2, -1], [-1, -2]] as const
const LIT = RIM.map(([i, j]) => (i + j > 1 ? between(INK.own, INK.shade, REEL.dim) : INK.own))
const TAUT = 260
const DOTS: Readonly<Record<string, RGB>> = { crate: [185, 135, 62], panel: [86, 106, 166], girder: [164, 173, 192], drum: [180, 95, 72] }

/* What floats out there, behind him and his ship. */
export function paintScrap(s: Screen, X: number, Y: number, { scrap }: StationLine): void {
  for (const { is, x, y, turn, broken } of scrap.all) {
    const [cx, cy] = [Math.floor(X + x), Math.floor(Y + y)]
    if (!broken && cx > -30 && cy > -30 && cx < s.w + 30 && cy < s.h + 30) {
      layLoose(s, is, turn, cx, cy)
    }
  }
}

/* The line somebody left there: its hook in the hull, the rope that floats, and the reel with its lamp. */
export function paintFind(s: Screen, X: number, Y: number, { find }: StationLine, calm: boolean): void {
  if (!find.here) {
    return
  }
  let from = find.at(0)
  for (let k = 1; k <= FIND.points; k++) {
    const to = find.at(k / FIND.points)
    s.stroke(X + from.x, Y + from.y + 1, X + to.x, Y + to.y + 1, INK.shade, 0.85)
    s.stroke(X + from.x, Y + from.y, X + to.x, Y + to.y, INK.rope)
    from = to
  }
  hook(s, X + find.bit.x, Y + find.bit.y, Math.PI / 2)
  const [x, y] = [Math.floor(X + from.x), Math.floor(Y + from.y)]
  laySprite(s, spriteOf('reel', 0, true), x, y)
  const lit = calm ? 0.8 : 0.55 + 0.45 * Math.sin(find.t * 2.4)
  s.ink(x, y, INK.own)
  s.glow(x, y, FIND.glow, INK.own, 0.6 * lit, 4)
}

/* The rope, its hook, what it would take next, and the sparks. */
export function paintLine(s: Screen, X: number, Y: number, line: StationLine, t: number, calm: boolean): void {
  if (line.shot.out) {
    rope(s, X, Y, line)
    hook(s, X + line.shot.tip.x, Y + line.shot.tip.y, line.shot.way)
  }
  if (line.ringed !== null) {
    rings(s, X, Y, line.ringed, calm ? 0 : t)
  }
  const { hand, aim } = line
  const end = line.free && aim.beyond ? aim.toward(hand) : null
  if (end !== null) {
    paintBeyond(s, { x: X + hand.x, y: Y + hand.y }, { x: X + end.x, y: Y + end.y })
  }
  for (const { x, y, c, left, lasts, size } of line.bits.all) {
    const a = clamp((left / lasts) * 1.6)
    if (size === 1) {
      s.add(Math.floor(X + x), Math.floor(Y + y), c[0], c[1], c[2], a)
    } else {
      s.ink(Math.floor(X + x), Math.floor(Y + y), c, a)
      s.ink(Math.floor(X + x) + 1, Math.floor(Y + y), c, a * 0.7)
    }
  }
}

function rope(s: Screen, X: number, Y: number, { rope: { x, y }, held }: StationLine): void {
  const c = between(INK.rope, INK.taut, clamp((held?.swing.strain ?? 0) / TAUT))
  const lay = (a: Spot, b: Spot): void => {
    s.stroke(X + a.x, Y + a.y + 1, X + b.x, Y + b.y + 1, INK.shade, 0.85)
    s.stroke(X + a.x, Y + a.y, X + b.x, Y + b.y, c)
  }
  const wrap = held?.wrap ?? null
  if (wrap !== null) {
    let from: Spot = wrap.bit
    for (const b of wrap.bends) {
      lay(from, b)
      from = b
    }
  }
  for (let k = 0; k + 1 < SEEN.points; k++) {
    lay({ x: x[k], y: y[k] }, { x: x[k + 1], y: y[k + 1] })
  }
}

/* Three claws on a shaft. */
export function hook(s: Screen, x: number, y: number, way: number): void {
  const at = (a: number, r: number): [number, number] => [x + Math.cos(a) * r, y + Math.sin(a) * r]
  s.stroke(x, y, ...at(way + Math.PI, HOOK.shaft), INK.dark)
  for (const k of [-HOOK.wide, 0, HOOK.wide]) {
    s.stroke(x, y, ...at(way + Math.PI + k, HOOK.barb), INK.hook)
  }
  s.ink(x, y, INK.taut)
}

/* The colour of all that is the line's, so that it is never taken for what E does. */
function rings(s: Screen, X: number, Y: number, what: Ringed, t: number): void {
  const r = what.is === 'scrap' ? what.piece.r + RING.off : RING.r
  const [x, y] = [Math.round(X + what.x), Math.round(Y + what.y)]
  arcs(s, x, y + 1, r, t * RING.turns, INK.dark, 0.7)
  arcs(s, x, y, r, t * RING.turns, INK.own, RING.a)
  if (what.is !== 'scrap') {
    s.ink(x, y, INK.own, 0.9)
  }
}

/* The cells of four arcs about a middle, for each size and each of the turns between one arc and the next: across and down, no cell twice in an arc. */
const ARCS = new Map<number, Int16Array>()

function arcsOf(r: number, phase: number): Int16Array {
  const key = Math.round(r * 16) * RING.phases + phase
  let cells = ARCS.get(key)
  if (cells === undefined) {
    const out: number[] = []
    const steps = Math.ceil((TAU * RING.gap * r * 1.5) / RING.arcs)
    for (let q = 0; q < RING.arcs; q++) {
      let [wasX, wasY] = [NaN, NaN]
      for (let k = 0; k <= steps; k++) {
        const at = (TAU * (phase / RING.phases + q + (k / steps) * RING.gap)) / RING.arcs
        const [i, j] = [Math.round(Math.cos(at) * r), Math.round(Math.sin(at) * r)]
        if (i !== wasX || j !== wasY) {
          out.push(i, j)
        }
        ;[wasX, wasY] = [i, j]
      }
    }
    cells = Int16Array.from(out)
    ARCS.set(key, cells)
  }
  return cells
}

/* About a whole cell. */
export function arcs(s: Screen, x: number, y: number, r: number, turned: number, c: RGB, a: number): void {
  const whole = (turned * RING.arcs) / TAU
  const cells = arcsOf(r, Math.floor((whole - Math.floor(whole)) * RING.phases))
  for (let k = 0; k < cells.length; k += 2) {
    s.ink(x + cells[k], y + cells[k + 1], c, a)
  }
}

/* On his hip: as much of its rim shines as is wound up again. X, Y is his middle in the picture. */
export function paintReel(s: Screen, X: number, Y: number, { turn, left }: { turn: number; left: boolean }, { full, clicks }: { full: number; clicks: number }, a = 1): void {
  const [i, j] = [left ? REEL.side : -REEL.side, REEL.down]
  const [c, n] = [Math.cos(turn), Math.sin(turn)]
  const [x, y] = [Math.round(X + i * c - j * n), Math.round(Y + i * n + j * c)]
  s.disc(x, y, REEL.core, INK.dark, a)
  s.ink(x, y, full >= 1 ? INK.taut : INK.shade, a)
  RIM.forEach(([p, q], k) => s.ink(x + p, y + q, k / RIM.length < full ? LIT[k] : INK.shade, a))
  if (clicks > 0) {
    s.glow(x, y, 6, INK.own, 0.5, 3)
  }
}

/* All of it from farther off, `g` as large. */
export function paintSmallLine(s: Screen, X: number, Y: number, g: number, line: StationLine): void {
  for (const { is, x, y, r, broken } of line.scrap.all) {
    if (!broken) {
      s.disc(Math.round(X + x * g), Math.round(Y + y * g), Math.max(1, r * g * 0.8), DOTS[is])
    }
  }
  if (line.shot.out) {
    const { hand, shot: { tip }, held } = line
    let from: Spot = tip
    for (const b of [...(held?.wrap?.bends ?? []), hand]) {
      s.stroke(X + from.x * g, Y + from.y * g, X + b.x * g, Y + b.y * g, INK.rope)
      from = b
    }
  }
  const { ringed } = line
  if (ringed !== null) {
    ringOf(s, { x: Math.round(X + ringed.x * g), y: Math.round(Y + ringed.y * g), rx: 4, ry: 4 }, INK.own, 0.9)
  }
}
