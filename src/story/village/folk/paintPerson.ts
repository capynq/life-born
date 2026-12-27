import { mix, type RGB } from '../../base/math'
import type { Screen } from '../../base/screen'
import { paintLoad } from '../../hands/things/load'
import { FORE } from '../../land/ground/ground.constants'
import type { Here } from '../../land/here'
import { taken } from '../../land/near/figure/fineHero'
import { paintCut } from '../../land/near/fineCut'
import { NearScreen } from '../../land/near/nearScreen'
import { SHINE } from '../roles/roles.constants'
import { paintRole } from '../roles/paintRole'
import { isBright } from '../roles/blade'
import { BLADE, BODY, CHILD, CLAY, EDGE, FALLEN, GROWN, HAFT, HAT, IRON, LEGS, LONG, NO, NO_SIGN, SHADE, SHEAF, WOOD } from './folk.constants'
import { paintFine } from './near/finePerson'
import { shakeOf, strokeOf } from './near/strokes'
import type { Person } from './person'

/* The upper part, its head turned aside if he shakes it. */
function upperOf(q: Person): readonly string[] {
  const { child } = q.looks
  const all = child ? CHILD : GROWN
  const way = shakeOf(q)
  const rows = all[q.refuses > 0 && q.refuses < NO.lasts - NO.looks ? 'front' : q.face]
  const head = child ? NO.childHead : NO.head
  return way === 0 ? rows : [...all.side.slice(0, head).map((r) => (way > 0 ? r : [...r].reverse().join(''))), ...rows.slice(head)]
}

/* One knocked over sits up before he stands. */
const sits = ({ does, fallen }: Person): boolean => does === 'sit' || fallen > 0

function bodyOf(q: Person): readonly string[] {
  const { looks, gait, face } = q
  const side = face === 'side' ? 'side' : 'front'
  const body = upperOf(q)
  const legs = (looks.long ? LONG : LEGS)[side][Math.floor(gait * 4) % 4]
  const rows = looks.hat && q.role === null ? [...HAT, ...body.slice(2)] : body
  return sits(q) ? [...rows, side === 'side' ? '..llf..' : '..f.f..'] : [...rows, ...(looks.child ? legs.slice(1) : legs)]
}

/* From so many points a cell on the limbs of the near drawing do this. */
const OWN_ARMS = 2

/* So far beyond the picture's rim nothing of one, nor of the shadow, is on it. */
const AWAY = { side: 15, over: 9, under: 20 }

/* One who treads water shows no more than head and arms. */
const SWIMS = 7

type Ink = (i: number, j: number) => RGB | undefined

const blend = (a: RGB, b: RGB, f: number): RGB => [mix(a[0], b[0], f), mix(a[1], b[1], f), mix(a[2], b[2], f)]

/* The sprite, its upper part leaning over by so much. */
function inkOf(q: Person, rows: readonly string[], bend: number): Ink {
  const flip = q.face === 'side' && q.left && shakeOf(q) === 0
  const low = Math.round(bend * 2)
  const coat: Readonly<Record<string, RGB>> = q.role === null ? {} : q.looks.dye
  const shine = q.role === null || q.hop.lit <= 0 ? null : SHINE[q.role][0]
  return (i, j) => {
    const row = j < BODY.waist ? j - low : j
    const lean = j < BODY.waist ? Math.round((BODY.waist - j) * bend * 0.55) : 0
    const at = (flip ? BODY.wide - 1 - i : i) - lean
    if (row < 0 || row >= rows.length || at < 0 || at >= BODY.wide) {
      return undefined
    }
    const c = coat[rows[row][at]] ?? q.looks.inks[rows[row][at]]
    return shine === null || c === undefined ? c : blend(c, shine, q.hop.lit)
  }
}

/* One of them where he stands, or lies: small from afar, and from near limb by limb. */
export function paintPerson(p: Screen, q: Person, here: Here, t: number): void {
  const X = here.x(q.col)
  const Y = here.y(q.row, q.col)
  if (here.ground === null || X < -AWAY.side || Y < -AWAY.over || X > p.w + AWAY.side || Y > p.h + AWAY.under) {
    return
  }
  const { sun } = here.ground
  const much = p instanceof NearScreen ? taken(p.close) : 0
  p.carry(X, Y, () => {
    if (much < 1) {
      p.smoothly(() => (q.lies ? paintFallen(p, q, here) : paintSmall(p, q, here, t)))
    }
    if (much > 0 && p instanceof NearScreen) {
      const [x, y] = [Math.round(X), Math.round(Y)]
      paintFine(p, q, here, sun, { x, y, sunk: sunkOf(q, here), share: much, t })
      const top = y - (q.looks.child ? 8 : 12) - Math.round(q.hop.up)
      if (q.fallen === 0 && !q.down && !here.hides(x, top + 4, Math.round(q.row))) {
        p.smoothly(() => paintBorne(p, q, x - BODY.mid, top, t))
        paintNo(p, q, x - BODY.mid, top)
      }
    }
  })
}

/* How much of him the water hides. */
const sunkOf = (q: Person, here: Here): number => (q.swims ? SWIMS : q.gait >= 0 && here.wet(q.col, q.row) > 0 ? 2 : 0)

function paintSmall(p: Screen, q: Person, here: Here, t: number): void {
  const g = here.ground
  const X = here.x(q.col)
  const Y = here.y(q.row, q.col)
  if (g === null) {
    return
  }
  const { bend, up } = strokeOf(q)
  const rows = bodyOf(q)
  const wet = sunkOf(q, here)
  const bob = Math.floor(q.gait * 4) % 2
  const x = Math.round(X) - BODY.mid
  const y = Math.round(Y - q.hop.up) - rows.length + 1 - bob + wet - (sits(q) ? 2 : 0)
  const end = rows.length - wet
  const at = Math.round(q.row)
  for (let k = 1; k < end; k++) {
    p.ink(X - g.sun.x * k * 1.15, Y - g.sun.y * k * 0.7 * FORE, SHADE, 0.32)
    p.ink(X - g.sun.x * k * 1.15 + 1, Y - g.sun.y * k * 0.7 * FORE, SHADE, 0.32)
  }
  const ink = inkOf(q, rows, bend)
  for (let j = -1; j <= end; j++) {
    for (let i = -2; i <= BODY.wide + 4; i++) {
      const c = j < end ? ink(i, j) : undefined
      const rim = c === undefined && j < end && (ink(i - 1, j) ?? ink(i + 1, j) ?? ink(i, j - 1) ?? ink(i, j + 1)) !== undefined
      if ((c === undefined && !rim) || here.hides(x + i, y + j, at)) {
        continue
      }
      if (c !== undefined) {
        p.ink(x + i, y + j, c)
      } else {
        p.ink(x + i, y + j, EDGE, 0.62)
      }
    }
  }
  if (!here.hides(x + BODY.mid, y + 4, at)) {
    paintRole(p, q, { cx: x + BODY.mid, y, way: q.left ? -1 : 1 })
    paintBurden(p, q, x, y, up, bend)
    paintWave(p, q, x, y, t)
    paintPoint(p, q, here, x, y)
    paintBorne(p, q, x, y, t)
    paintNo(p, q, x, y)
  }
}

/* On his back, his head the way he looked, till he sits up. */
function paintFallen(p: Screen, q: Person, here: Here): void {
  const X = here.x(q.col)
  const Y = here.y(q.row, q.col)
  const rows = bodyOf(q)
  const ink = inkOf(q, rows, 0)
  const way = q.left ? -1 : 1
  const at = Math.round(q.row)
  for (let j = 0; j < rows.length; j++) {
    const x = Math.round(X + way * (rows.length / 2 - j))
    p.ink(x, Y + 1, SHADE, 0.32)
    for (let i = 0; i < BODY.wide; i++) {
      const c = ink(i, j)
      const y = Math.round(Y - (BODY.wide - 1 - i) * FALLEN.flat)
      if (c !== undefined && !here.hides(x, y, at)) {
        p.ink(x, y, c)
      }
    }
  }
}

/* Not for us. */
function paintNo(p: Screen, q: Person, x: number, y: number): void {
  if (q.refuses <= 0 || q.refuses > NO.lasts - NO.looks) {
    return
  }
  if (p instanceof NearScreen && p.fine > 1) {
    paintCut(p, 'no', { ...NO_SIGN, grain: 0, ragged: 0 }, x + BODY.mid - 4, y - NO_SIGN.up)
    return
  }
  NO_SIGN.rows.forEach((row, j) => [...row].forEach((k, i) => {
    if (k === 'w' || k === 'r') {
      p.ink(x + BODY.mid - 4 + i, y - NO_SIGN.up + j, NO_SIGN.inks[k])
    }
  }))
}

/* Something of the stranger's, or for him, held high in both hands; bent down it is on the ground before him. */
function paintBorne(p: Screen, q: Person, x: number, y: number, t: number): void {
  if (q.bears === null) {
    return
  }
  const cx = x + BODY.mid
  if (q.does === 'lay') {
    paintLoad(p, q.bears, cx + (q.left ? -9 : 9), y + 12, t)
    return
  }
  const { s, c } = q.looks.inks
  for (const side of p.fine > OWN_ARMS ? [] : [-4, 4]) {
    p.ink(cx + side, y + 3, c)
    p.ink(cx + side, y + 2, c)
    p.ink(cx + side, y + 1, s)
    p.ink(cx + side, y, s)
  }
  paintLoad(p, q.bears, cx, y - 4, t)
}

/* What is in the hands, or on the head. */
function paintBurden(p: Screen, q: Person, x: number, y: number, up: number, bend: number): void {
  const way = q.left ? -1 : 1
  const cx = x + BODY.mid
  const { s } = q.looks.inks
  if (q.load === 'jar') {
    if (q.does === 'draw' || q.does === 'lay') {
      jar(p, cx + way * 7, y + 9)
      return
    }
    jar(p, cx, y - 4)
    p.ink(cx + way * 2, y + 1, s)
    p.ink(cx + way * 3, y + 2, s)
    p.ink(cx + way * 3, y + 3, s)
  } else if (q.load === 'wood') {
    for (let i = -5; i <= 5; i++) {
      p.ink(cx + i, y + 3, WOOD[(i + 9) % 4 === 0 ? 1 : 0])
      p.ink(cx + i + 1, y + 4, WOOD[(i + 9) % 3 === 0 ? 0 : 1])
    }
  } else if (q.load === 'sheaf') {
    for (let j = 0; j < 5; j++) {
      for (let i = -1; i <= 1; i++) {
        p.ink(cx + way * 2 + i + (j === 0 ? Math.sign(i) : 0), y + 4 + j, SHEAF[(i + j) & 1])
      }
    }
  } else if (q.load === 'hoe') {
    hoe(p, q, cx, y, way, up, bend)
  }
}

function jar(p: Screen, x: number, y: number): void {
  for (const [j, half] of [[0, 1], [1, 0], [2, 1], [3, 2], [4, 1]] as const) {
    for (let i = -half; i <= half; i++) {
      p.ink(x + i, y + j, CLAY[i > 0 ? 1 : 0])
    }
  }
}

/* Over the shoulder on the way; else it goes up behind him and comes down before him. */
function hoe(p: Screen, q: Person, cx: number, y: number, way: number, up: number, bend: number): void {
  const works = q.does === 'hoe' || q.does === 'chop'
  const a = works ? (up > 0 ? -0.5 - up * 1.5 : bend > 0.4 ? 0.75 : -1.2) : -2.2
  const hx = cx + way * (works ? 3 + Math.round(bend * 2) : 2)
  const hy = y + 6 + Math.round(bend * 2)
  const long = 9
  for (let k = works && up === 0 && bend < 0.4 ? -6 : -2; k <= long; k++) {
    p.ink(hx + way * Math.cos(a) * k, hy + Math.sin(a) * k, HAFT)
  }
  const ex = hx + way * Math.cos(a) * long
  const ey = hy + Math.sin(a) * long
  const blade = isBright(q) ? IRON.blade : BLADE
  p.ink(ex, ey, blade)
  p.ink(ex - way * Math.sin(a) * -1, ey + Math.cos(a), blade)
  p.ink(ex - way * Math.sin(a) * -2, ey + Math.cos(a) * 2, blade)
  p.ink(hx, hy, q.looks.inks.s)
}

/* An arm up, going slowly from side to side. */
function paintWave(p: Screen, q: Person, x: number, y: number, t: number): void {
  if (!q.waves || q.load === 'jar' || q.bears !== null) {
    return
  }
  const { s, c } = q.looks.inks
  const way = q.left ? -1 : 1
  const low = q.looks.child ? 3 : 4
  const sway = Math.round(Math.sin(t * 7 + q.id * 2) * 1.3)
  p.ink(x + BODY.mid + way * 4, y + low, c)
  p.ink(x + BODY.mid + way * 5, y + low - 1, c)
  p.ink(x + BODY.mid + way * 5 + (sway > 0 ? 1 : 0), y + low - 2, s)
  p.ink(x + BODY.mid + way * 5 + sway, y + low - 3, s)
}

/* An arm stretched out to what he shows, with the hand at its end. */
function paintPoint(p: Screen, q: Person, here: Here, x: number, y: number): void {
  if (q.points === null || q.bears !== null) {
    return
  }
  const { s, c } = q.looks.inks
  const way = here.x(q.points.x) < x + BODY.mid ? -1 : 1
  const fx = x + BODY.mid + way * 2
  const fy = y + (q.looks.child ? 3 : 5)
  const a = Math.atan2(here.flat(q.points.y) - fy, here.x(q.points.x) - fx)
  const long = q.looks.child ? 5 : 7
  for (let k = 0; k <= long; k++) {
    p.ink(fx + Math.cos(a) * k, fy + Math.sin(a) * k, k > long - 2 ? s : c)
  }
}
