import { smooth, TAU } from '../base/math'
import type { Screen } from '../base/screen'
import type { Ground } from '../land/ground/ground'
import type { Here, Standing } from '../land/here'
import { ringOf } from '../land/near/rings'
import { apart } from '../village/lay/lie'
import { seenAt, type Bench } from './bench'
import { ARM, RINGED } from './hands.constants'
import { FLAME, GLAD, PULL, SHADE, WARM } from './things/inks.constants'
import type { Hands } from './hands'
import { isBall, paintLoad, type Thing } from './things/load'
import { paintPoured } from './things/water'
import type { Torch } from './weld/torch'

/* From the ground's picture to the screen. */
const right = (here: Here, x: number): number => here.x(x)
const down = (here: Here, y: number): number => here.flat(y)

/* Something that lies there: its shadow, and a sign that the hand could have it. */
function paintThing(p: Screen, k: Thing, h: Hands, { here, pilot }: Bench, g: Ground): void {
  const x = right(here, k.col)
  const y = down(here, seenAt(here, k))
  const dark = x - g.sun.x * 4
  p.spread(dark - 6, y, dark + 6, y + 2, 0.3, (X, Y) => (p.fine > 1 && ((X - dark) / 6.6) ** 2 + ((Y - y - 1) / 1.7) ** 2 > 1 ? null : SHADE))
  const up = (k.air?.z ?? 0) + (k === h.nearby.thing ? 1 + Math.sin(h.t * 3.4) : 0)
  if (k.air !== null && isBall(k.kind) && h.loose.pours(k)) {
    paintPoured(p, k.kind, x, y - up, { x: k.air.vc, y: k.air.vr - k.air.vz }, h.t)
    return
  }
  paintLoad(p, k, x, y - up, h.t, h.held.item === null && apart(k, pilot) < ARM.reach ? 1 : 0.6)
}

export const lying = (p: Screen, h: Hands, bench: Bench, g: Ground): Standing[] => bench.yard.things.map((k) => ({ row: k.row, paint: () => paintThing(p, k, h, bench, g) }))

/* Over his head, painted with him. */
export function paintBorne(p: Screen, h: Hands, { here }: Bench): void {
  const { glass, item, full } = h.held
  if (glass !== null && item === null) {
    paintLoad(p, { kind: glass.kind, shape: 0, full: 0 }, right(here, glass.x), down(here, glass.y), h.t)
  }
  if (item !== null && !h.held.grip) {
    paintLoad(p, { ...item, full }, right(here, h.held.at.x), down(here, h.held.at.y), h.t)
  }
}

/* The places that would take what he has are warm. */
function paintWarm(p: Screen, h: Hands, { here }: Bench): void {
  const kind = h.loose.sent[0]?.item.kind ?? h.held.item?.kind
  if (kind === undefined) {
    return
  }
  const breath = 0.5 + 0.5 * Math.sin(h.t * 3)
  const r = 7 + breath * 1.5
  const open = h.spots.open(kind)
  for (const k of open.length > 0 || kind === 'iron' ? open : (['hatch'] as const)) {
    const at = h.spots.at(k)
    const x = right(here, at.x)
    const y = down(here, at.y)
    p.glow(x, y, 14, WARM, 0.34 + 0.22 * breath, 5)
    if (p.fine > 1) {
      ringOf(p, { x, y, rx: r, ry: r * 0.8, dashes: 4, much: 0.33, turned: h.t * 0.4 }, WARM, 0.9)
      continue
    }
    for (let a = 0; a < 36; a++) {
      if (a % 9 > 2) {
        const b = (a / 36) * TAU + h.t * 0.4
        p.add(x + Math.cos(b) * r, y + Math.sin(b) * r * 0.8, 255, 226, 150, 0.85)
      }
    }
  }
}

/* A ring on the water that could be scooped. */
function paintPool(p: Screen, h: Hands, { here }: Bench): void {
  if (h.nearby.pool === null || h.held.item !== null) {
    return
  }
  const f = (h.t / 1.5) % 1
  const r = 2 + f * 7
  const x = right(here, h.nearby.pool.col)
  const y = down(here, seenAt(here, h.nearby.pool))
  if (p.fine > 1) {
    ringOf(p, { x, y, rx: r, ry: r * 0.6 }, [214, 244, 255], (1 - f) * smooth(0, 0.2, f) * 0.75)
    return
  }
  for (let a = 0; a < 40; a++) {
    const b = (a / 40) * TAU
    p.add(x + Math.cos(b) * r, y + Math.sin(b) * r * 0.6, 214, 244, 255, (1 - f) * smooth(0, 0.2, f) * 0.75)
  }
}

interface Line {
  x0: number
  y0: number
  x1: number
  y1: number
}

/* The glove's pull: a slack thread of light. */
function paintThread(p: Screen, { x0, y0, x1, y1 }: Line, t: number): void {
  const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0)) || 1
  const at = (f: number): [number, number] => [x0 + (x1 - x0) * f, y0 + (y1 - y0) * f + Math.sin(f * Math.PI) * (3 + Math.sin(t * 5 + f * 6))]
  for (let k = 0; k <= n; k++) {
    const f = k / n
    const a = 0.3 + 0.3 * Math.sin(f * 9 - t * 9) ** 2
    if (p.fine > 1) {
      const [x, y] = at(f)
      p.shed(x - 1, y - 1, x + 1, y + 1, PULL, (X, Y) => (Math.hypot(X - x, Y - y) < 0.62 ? a : 0))
    } else {
      p.add(...at(f), ...PULL, a)
    }
  }
  p.glow(x0, y0, 6, PULL, 0.6, 4)
}

function paintFlame(p: Screen, { flame }: Torch, bench: Bench, feet: number): void {
  if (flame === null) {
    return
  }
  const { here, pilot } = bench
  const x = right(here, flame.x)
  const y = down(here, flame.y)
  const hx = right(here, pilot.col) + (pilot.left ? -6 : 6)
  const hy = down(here, feet) - 9
  p.beam(hx, hy, x, y, [150, 210, 255], 0.5)
  p.disc(hx, hy, 1, [70, 78, 104])
  p.glow(x, y, flame.hot ? 19 : 11, FLAME, flame.hot ? 0.85 : 0.5, 5)
  p.disc(x, y, flame.hot ? 1 : 0, [255, 253, 240])
}

/* What is seen over everything that stands there: her seams, what would take a thing, what is on its way, and the flame. */
/* The one thing E would do, ringed. */
function paintRinged(p: Screen, { ringed, t }: Hands, { here }: Bench): void {
  if (ringed !== null) {
    const { rx, ry, dim, lit } = RINGED
    const a = dim + (lit - dim) * (0.5 + 0.5 * Math.sin(t * 3.4))
    ringOf(p, { x: right(here, ringed.x), y: down(here, ringed.y), rx, ry }, WARM, a)
  }
}

export function paintOver(p: Screen, h: Hands, bench: Bench, afoot: boolean): void {
  const { here, pilot } = bench
  for (const k of h.spots.seams) {
    const at = h.spots.at(k.part)
    k.paint(p, right(here, at.x), down(here, at.y), h.t)
  }
  if (h.hold.glad > 0) {
    const at = h.spots.at('hatch')
    p.glow(right(here, at.x), down(here, at.y), 26, GLAD, 0.8 * h.hold.glad, 6)
  }
  if (afoot) {
    paintWarm(p, h, bench)
    paintPool(p, h, bench)
    paintRinged(p, h, bench)
  }
  if (h.held.grip && h.held.item !== null) {
    const x = right(here, h.held.at.x)
    const y = down(here, h.held.at.y)
    const side = pilot.face === 'side' && pilot.left ? -5 : 5
    paintThread(p, { x0: right(here, pilot.col) + side, y0: down(here, h.held.feet) - 9, x1: x, y1: y }, h.t)
    paintLoad(p, { ...h.held.item, full: h.held.full }, x, y, h.t)
  }
  for (const k of h.loose.sent) {
    const to = h.spots.at(k.to)
    const f = smooth(0, 1, k.t)
    paintLoad(p, k.item, right(here, k.x + (to.x - k.x) * f), down(here, k.y + (to.y - k.y) * f) - Math.sin(f * Math.PI) * 7, h.t)
  }
  paintFlame(p, h.torch, bench, h.held.feet)
}
