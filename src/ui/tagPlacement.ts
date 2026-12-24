import type { Box } from './civBanners'
import { CORNER_SHARE, HELD_GAP_PX, NEW_GAP_PX, TAG_LEAD_PX } from './tagPlacement.constants'

/* A disc no tag may touch: a world with its rings, a star, a swarm's plates. With a `side` it is a box, that far to the right and left and `r` up and down: a world with its stations, whose orbit is seen nearly from its edge. */
export interface TagDisc {
  x: number
  y: number
  r: number
  side?: number
  /* Where something only passes now and then: a tag goes elsewhere if it can, and else lies over it. */
  soft?: boolean
}

/* A tag asking for a place beside its world: the world's centre and drawn reach, the tag's own size and how much it matters. */
export interface TagAsk extends TagDisc {
  key: string
  w: number
  h: number
  rank: number
  /* Where it would rather stand: a name beside its world, a banner over it. */
  over: boolean
}

type Spot = (a: TagAsk) => Box

const at = (a: TagAsk, x: number, y: number): Box => ({ x: Math.round(x), y: Math.round(y), w: a.w, h: a.h })
const sideOf = (a: TagAsk): number => a.side ?? a.r
const corner = (a: TagAsk): number => a.r * CORNER_SHARE + TAG_LEAD_PX / 2
/* A corner spot of a box lies over or under it. */
const rise = (a: TagAsk): number => (a.side === undefined ? corner(a) : a.r + TAG_LEAD_PX)

const right: Spot = (a) => at(a, a.x + sideOf(a) + TAG_LEAD_PX, a.y - a.h / 2)
const left: Spot = (a) => at(a, a.x - sideOf(a) - TAG_LEAD_PX - a.w, a.y - a.h / 2)
const above: Spot = (a) => at(a, a.x - a.w / 2, a.y - a.r - TAG_LEAD_PX - a.h)
const below: Spot = (a) => at(a, a.x - a.w / 2, a.y + a.r + TAG_LEAD_PX)
const upRight: Spot = (a) => at(a, a.x + corner(a), a.y - rise(a) - a.h)
const downRight: Spot = (a) => at(a, a.x + corner(a), a.y + rise(a))
const upLeft: Spot = (a) => at(a, a.x - corner(a) - a.w, a.y - rise(a) - a.h)
const downLeft: Spot = (a) => at(a, a.x - corner(a) - a.w, a.y + rise(a))

const SPOTS: readonly Spot[] = [right, left, above, below, upRight, downRight, upLeft, downLeft]
const BESIDE: readonly number[] = [0, 1, 4, 5, 6, 7, 3, 2]
const OVER: readonly number[] = [2, 3, 0, 1, 4, 6, 5, 7]

export function boxesMeet(a: Box, b: Box, gap: number): boolean {
  return a.x < b.x + b.w + gap && b.x < a.x + a.w + gap && a.y < b.y + b.h + gap && b.y < a.y + a.h + gap
}

export function boxMeetsDisc(b: Box, d: TagDisc, gap: number): boolean {
  if (d.side !== undefined) {
    return boxesMeet(b, { x: d.x - d.side, y: d.y - d.r, w: 2 * d.side, h: 2 * d.r }, gap)
  }
  const dx = d.x - Math.min(b.x + b.w, Math.max(b.x, d.x))
  const dy = d.y - Math.min(b.y + b.h, Math.max(b.y, d.y))
  const reach = d.r + gap
  return dx * dx + dy * dy < reach * reach
}

/* The names and banners of one screen, placed most important first: each keeps the spot it had while that is free, else takes the first free one round its world, else one that only soft discs reach, else gives way. A placed tag lies whole on the screen and touches no other disc, no box and no other tag. */
export class TagBoard {
  private held = new Map<string, number>()

  place(asks: readonly TagAsk[], discs: readonly TagDisc[], boxes: readonly Box[], width: number, height: number): Map<string, Box> {
    const placed = new Map<string, Box>()
    const kept = new Map<string, number>()
    const hard = discs.filter((d) => d.soft !== true)
    const soft = discs.filter((d) => d.soft === true)
    const clear = (box: Box, gap: number): boolean => !soft.some((d) => boxMeetsDisc(box, d, gap))
    const free = (box: Box, gap: number): boolean => {
      if (box.x < 0 || box.y < 0 || box.x + box.w > width || box.y + box.h > height) {
        return false
      }
      if (hard.some((d) => boxMeetsDisc(box, d, gap)) || boxes.some((b) => boxesMeet(box, b, gap))) {
        return false
      }
      for (const other of placed.values()) {
        if (boxesMeet(box, other, gap)) {
          return false
        }
      }
      return true
    }
    for (const ask of [...asks].sort((a, b) => b.rank - a.rank || (a.key < b.key ? -1 : 1))) {
      const had = this.held.get(ask.key)
      const holds = had !== undefined && free(SPOTS[had](ask), HELD_GAP_PX) ? had : undefined
      if (holds !== undefined && clear(SPOTS[holds](ask), HELD_GAP_PX)) {
        placed.set(ask.key, SPOTS[holds](ask))
        kept.set(ask.key, holds)
        continue
      }
      const open = (ask.over ? OVER : BESIDE).filter((k) => free(SPOTS[k](ask), NEW_GAP_PX))
      const spot = open.find((k) => clear(SPOTS[k](ask), NEW_GAP_PX)) ?? holds ?? open[0]
      if (spot !== undefined) {
        placed.set(ask.key, SPOTS[spot](ask))
        kept.set(ask.key, spot)
      }
    }
    this.held = kept
    return placed
  }
}
