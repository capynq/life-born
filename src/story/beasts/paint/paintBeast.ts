import type { Screen } from '../../base/screen'
import type { Here } from '../../land/here'
import { taken } from '../../land/near/figure/fineHero'
import { NearScreen, type Sheet } from '../../land/near/nearScreen'
import type { Beast } from '../herd/beast'
import { Drawing } from './drawing'
import { GLOW, TURN, TURNS } from './paint.constants'

const inCells = new WeakMap<Beast, Drawing>()
const inPoints = new WeakMap<Beast, Drawing>()

function drawingOf(who: Beast, known: WeakMap<Beast, Drawing>): Drawing {
  let one = known.get(who)
  if (one === undefined) {
    one = new Drawing()
    known.set(who, one)
  }
  return one
}

/* Where its head is as it was last drawn, from its feet; null: it is not in the picture. */
export function faceOf(who: Beast): Drawing['face'] | null {
  const one = [inPoints.get(who), inCells.get(who)].find((k) => k !== undefined && k.fine > 0)
  return one?.face ?? null
}

const finely = (p: Screen): number => (p instanceof NearScreen ? taken(p.close) : 0)

/* Which of those in the picture are drawn anew in this frame: the few that have moved most since they were. */
export function turnsOf(p: Screen, all: readonly Beast[]): ReadonlySet<Beast> {
  const near = finely(p) > 0
  const stirred = all.map((who) => {
    const one = drawingOf(who, near ? inPoints : inCells)
    const much = one.stirred(who)
    return { who, much: near && one.fine !== p.fine ? TURNS.first + Math.min(much, TURNS.first) : much }
  }).sort((a, b) => b.much - a.much)
  return new Set(stirred.slice(0, near && p.fine >= TURNS.near ? TURNS.one : TURNS.most).filter((k, i) => k.much > (i === 0 ? TURN.from : TURN.late)).map((k) => k.who))
}

/* A sheet of whole cells, on a picture of whatever kind. */
function put(p: Screen, x: number, y: number, { w, cells, box }: Sheet): void {
  if (box === undefined) {
    return
  }
  for (let j = box.j0; j < box.j1; j++) {
    for (let i = box.i0; i < box.i1; i++) {
      const c = cells[j * w + i]
      if (c !== 0) {
        p.set(x + i, y + j, c & 255, (c >>> 8) & 255, (c >>> 16) & 255, (c >>> 24) / 255)
      }
    }
  }
}

/* In fine points; what was drawn for another zoom is stretched to this one until it is drawn anew. */
function finelyPut(p: NearScreen, { puppet, shade, fine: from }: Drawing, { x, y, low }: { x: number; y: number; low: number }, shaded: boolean, much: number): void {
  const { fine } = p
  const half = fine >> 1
  if (from === fine) {
    if (shaded) {
      p.blit(x, y, shade.left + half, shade.top + half, shade, much)
    }
    p.blit(x, low, puppet.left + half, puppet.top + fine, puppet, much)
    return
  }
  if (shaded) {
    p.stretch(x, y, [half, half], [shade.left, shade.top], shade, from, much)
  }
  p.stretch(x, low, [half, fine], [puppet.left, puppet.top], puppet, from, much)
}

const highOn = (who: Beast, here: Here): number => here.flat(who.row) - (who.high + who.up) * here.view.z

/* One beast where it stands: in cells from afar, in fine points from near, the one passing into the other. */
export function paintBeast(p: Screen, who: Beast, here: Here, turn: boolean): void {
  const { ground } = here
  if (ground === null) {
    return
  }
  const { sun } = ground
  const [X, Y] = [here.x(who.col), highOn(who, here)]
  const [x, y] = [Math.round(X), Math.round(Y + who.up * here.view.z)]
  const low = Math.round(Y + who.sunk)
  const much = finely(p)
  const shaded = who.sunk < 1
  p.carry(X, Y, () => {
    const near = much > 0 ? drawingOf(who, inPoints) : null
    if (near !== null && turn && p instanceof NearScreen) {
      near.draw(who, p.fine, here, sun, x, low)
    }
    const known = near !== null && near.fine > 0
    if (much >= 1 && known) {
      inCells.get(who)?.forget()
    } else {
      const one = drawingOf(who, inCells)
      const { puppet, shade } = one
      if (turn || one.fine === 0) {
        one.draw(who, 1, here, sun, x, low)
      }
      if (p instanceof NearScreen) {
        const print = one.printed(p.fine, shaded, low - y)
        p.blit(x, low, print.left, print.top, print)
      } else {
        if (shaded) {
          put(p, x + shade.left, y + shade.top, shade)
        }
        put(p, x + puppet.left, low + puppet.top + 1, puppet)
      }
    }
    if (known && p instanceof NearScreen) {
      finelyPut(p, near, { x, y, low }, shaded, much)
    } else if (near === null) {
      inPoints.get(who)?.forget()
    }
  })
}

/* The light in its coat, faint by day; it swells when it runs. */
export function glowBeast(p: Screen, who: Beast, here: Here, t: number, dark: number): void {
  const { kind: { glow, built }, pose, id } = who
  const [x, y] = [here.x(who.col), highOn(who, here)]
  if (glow === null || x < -GLOW.r || y < -GLOW.r || x > p.w + GLOW.r || y > p.h + GLOW.r || here.hides(Math.round(x), Math.round(y - built.leg), Math.round(who.row))) {
    return
  }
  const swells = 0.8 + 0.2 * Math.sin(t * GLOW.pace + id * 1.3)
  p.glow(x, y - built.leg, GLOW.r, glow, (GLOW.day + GLOW.dark * dark + GLOW.flees * pose.run) * swells)
}
