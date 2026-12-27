import { hash, TAU } from '../../base/math'
import type { Gear } from '../../gear/gear'
import type { Thing } from '../../hands/things/load'
import type { Ground } from '../../land/ground/ground'
import { MIDDLE } from '../../land/ground/ground.constants'
import { isOwn } from '../../land/edge/core'
import type { Cell } from '../../land/here'
import { ownsLine } from '../../land/line/find/find'
import { apart, offBy } from '../../village/lay/lie'
import { ROD } from '../rod.constants'
import { POSTS, SITE } from './storm.constants'

export interface Lamp extends Cell {
  high: number
  seed: number
  /* Seconds it burns still. */
  lit: number
  /* The ground it stands on. */
  of?: number
}

type IsOpen = (at: Cell) => boolean

/* Undefined is one who began with all he has. */
export const ownsRod = (gear: Gear | undefined): boolean => gear === undefined || gear.wears(ROD) || gear.hung.includes(ROD)

/* Where the storm hangs on a ground: a good walk from the middle, far from houses, beside water if there is any, and where no one sees it from the ground beside. */
export function siteOf(g: Ground, spot: number, isOpen: IsOpen): Cell | null {
  let best = -Infinity
  let out: Cell | null = null
  const start = g.hamlets[0]?.hearth ?? MIDDLE
  for (let k = 0; k < SITE.draws; k++) {
    const to = offBy(start, Math.cos(hash(k + spot, 911) * TAU) * (SITE.from + SITE.more * hash(k + spot, 912)), Math.sin(hash(k + spot, 911) * TAU) * (SITE.from + SITE.more * hash(k + spot, 912)))
    const at = { col: Math.round(to.col), row: Math.round(to.row) }
    if (!isOwn(at, SITE.over, SITE.under) || !isOpen(at) || g.hamlets.some((h) => apart(h.hearth, at) < h.reach + SITE.home)) {
      continue
    }
    let near = 0
    for (let n = 0; n < 16; n++) {
      const by = offBy(at, Math.cos((n / 16) * TAU) * SITE.water, Math.sin((n / 16) * TAU) * SITE.water)
      near += (g.wet[Math.round(by.row) * g.w + Math.round(by.col)] ?? 0) > 0 ? 1 : 0
    }
    const worth = Math.min(near, 5) - k * 0.03
    if (worth > best) {
      best = worth
      out = at
    }
  }
  return out
}

/* Whether a storm hangs over a ground, the rod taken or not. */
export const hasStorm = (spot: number): boolean => hash(spot, 941) < SITE.some

/* He who has the line finds the rod: it stands in the midst of a storm. Where she comes down from space there is one, and it is `laid` there until he takes one; of the grounds she reached over the land, `flown`, some have it. */
export function rodThing(g: Ground, spot: number, gear: Gear | undefined, isOpen: IsOpen, flown = false): Thing[] {
  const isNone = ownsRod(gear) || !ownsLine(gear) || g.airless || (flown && !hasStorm(spot))
  const at = isNone ? null : siteOf(g, spot, isOpen)
  return at === null ? [] : [{ kind: ROD, ...at, id: SITE.id, shape: 0, air: null, laid: true }]
}

/* The dead lamps that lead from it toward the middle, each a little off the line. */
export function lampsOf(at: Cell, spot: number, isOpen: IsOpen): Lamp[] {
  const d = apart(at, MIDDLE) || 1
  const way = { col: (MIDDLE.col - at.col) / d, row: (MIDDLE.row - at.row) / d }
  const out: Lamp[] = []
  for (let k = 0; k < POSTS.n; k++) {
    const far = POSTS.first + k * POSTS.step
    for (let n = 0; n < 5; n++) {
      const stray = (hash(spot * 7 + k * 5 + n, 921) - 0.5) * 2 * (POSTS.strays + n * 4)
      const to = { col: Math.round(at.col + way.col * far - way.row * stray), row: Math.round(at.row + way.row * far + way.col * stray * 0.6) }
      if (isOpen(to) && isOwn(to, SITE.over, SITE.under) && apart(to, MIDDLE) > POSTS.ship) {
        out.push({ ...to, high: POSTS.high + Math.round(hash(spot + k, 922) * 3), seed: Math.floor(hash(spot + k, 923) * 999), lit: 0, of: spot })
        break
      }
    }
  }
  return out
}
