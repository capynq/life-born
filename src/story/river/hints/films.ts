import { clamp, mix, type RGB } from '../../base/math'
import { stoneOn } from '../paint/paintStone'
import { flame, gladness, ground, hut, lander, pool } from '../../hints/film/cast'
import { hero, person } from '../../hints/film/figures'
import { GREEN, SNOW, WATER } from '../../hints/film/film.constants'
import type { Film } from '../../hints/film/films'
import type { Stage } from '../../hints/film/stage'

/* Water that is turned by hand: the stone of a lake pushed or the ice of one melted, and her fire that leads it over snow, or from a river another way. */
export type Turned = 'lean' | 'thaw' | 'branch'

interface Spot {
  x: number
  y: number
}

const LAKE = { x: 13, y: 13 } as const
const STONE = { x: 25, y: 20, r: 6 } as const
const HIM = { x: 37, y: 24 } as const
const HOME = { x: 41, y: 36 } as const
/* The way it takes from the lake down past them. */
const DOWN: readonly Spot[] = [{ x: 20, y: 16 }, { x: 25, y: 23 }, { x: 21, y: 30 }, { x: 30, y: 33 }, { x: 25, y: 41 }]
/* How far the stone goes with it. */
const ROLLS = 0.5
/* While it is pushed, and then it gives way. */
const HELD = [0.16, 0.5] as const
const [, opens] = HELD
/* How she flies over the snow, and the water after her. */
const LED: readonly Spot[] = [{ x: 12, y: 30 }, { x: 24, y: 34 }, { x: 36, y: 31 }, { x: 47, y: 34 }]

/* A river as it runs, and the way it is led from its bank. */
const OLD: readonly Spot[] = [{ x: 14, y: 0 }, { x: 10, y: 14 }, { x: 15, y: 28 }, { x: 9, y: 44 }]
const AWAY: readonly Spot[] = [{ x: 15, y: 28 }, { x: 26, y: 31 }, { x: 34, y: 38 }, { x: 46, y: 38 }]
const BURNS = [0.14, 0.82] as const
const FIRELIGHT: RGB = [255, 170, 80]

function along(way: readonly Spot[], f: number): Spot {
  const at = clamp(f) * (way.length - 1)
  const k = Math.min(way.length - 2, Math.floor(at))
  return { x: mix(way[k].x, way[k + 1].x, at - k), y: mix(way[k].y, way[k + 1].y, at - k) }
}

/* So much of a stream as has run, green or wet beside it, with light that goes down it. */
function stream({ s, t }: Stage, way: readonly Spot[], f: number, green: number): void {
  const n = 70
  const to = Math.floor(n * f)
  for (const [half, c, a] of [[4.4, GREEN, green], [2.4, WATER[0], 1], [1.4, WATER[1], 1]] as const) {
    for (let k = 0; k <= to && a > 0 && f > 0; k++) {
      const { x, y } = along(way, k / n)
      s.disc(x, y, half, c, a)
    }
  }
  for (let k = 0; k <= to && f > 0; k++) {
    if ((k - Math.floor(t * 16) + 700) % 9 < 3) {
      const { x, y } = along(way, k / n)
      s.ink(x, y, WATER[2])
    }
  }
}

/* The lake, what holds it, and what comes of it. */
function lake(k: Stage, ice: boolean): void {
  const runs = clamp((k.f - opens) / 0.26)
  const off = along(DOWN.slice(1), runs * ROLLS)
  ground(k)
  stream(k, DOWN, runs, k.at(opens + 0.16, 0.92) * 0.8)
  pool(k, LAKE.x, LAKE.y, 13, Math.round(8 - runs * 2))
  hut(k, HOME.x + 9, HOME.y - 4)
  const glad = k.f > opens + 0.24
  person(k, HOME.x, HOME.y - (glad ? Math.round(Math.abs(Math.sin(k.f * 26)) * 3) : 0), true)
  const at = runs > 0 ? off : { x: STONE.x, y: STONE.y }
  const left = ice ? 1 - k.held * 0.5 - runs * 0.5 : 1
  if (left > 0.1) {
    stoneOn(k.s, at.x, at.y + 4, { turn: runs * 5, shake: k.down ? 0.4 + k.held * 0.6 : 0, r: STONE.r * left, ice }, k.t)
  }
  gladness(k, HOME.x, HOME.y - 8, (k.f - opens - 0.24) / 0.22)
}

/* Her fire goes ahead, and the water after it. */
function led(k: Stage, way: readonly Spot[], green: number): void {
  const at = along(way, k.at(0.24, 0.8))
  stream(k, way, k.at(0.3, 0.92), green)
  if (k.down) {
    k.s.glow(at.x, at.y, 13, FIRELIGHT, 0.8, 5)
  }
  lander(k, at.x, at.y - 1, 'shut', 13, k.down ? 1 : 0.2)
  k.hand(way[0].x, way[0].y, at.x - way[0].x, at.y - way[0].y)
}

const PUSHED: Film = { lasts: 4.4, down: HELD, still: [0.4, 0.84], play: (k) => {
    lake(k, false)
    const leans = k.down
    hero(k, HIM.x - (leans ? 4 + k.held : 0), HIM.y, { left: true })
    k.hand(STONE.x, STONE.y)
  } }

export const RIVER: Record<'turn' | 'crack' | Turned, Film> = {
  turn: PUSHED,
  lean: PUSHED,
  crack: { lasts: 4.4, down: HELD, still: [0.4, 0.84], play: (k) => {
    lake(k, true)
    hero(k, HIM.x + 4, HIM.y, { left: true })
    if (k.down) {
      flame(k, HIM.x - 1, HIM.y - 8, STONE.x + 2, STONE.y - 1)
    }
    k.hand(STONE.x, STONE.y)
  } },

  thaw: { lasts: 4.2, down: BURNS, still: [0.3, 0.72], play: (k) => {
    ground(k)
    for (let j = 0; j < k.s.h; j++) {
      for (let i = 0; i < k.s.w; i++) {
        k.s.ink(i, j, SNOW[(i * 7 + j * 13) % 11 === 0 ? 1 : 0], 0.86)
      }
    }
    led(k, LED, 0)
  } },

  branch: { lasts: 4.6, down: BURNS, still: [0.3, 0.8], play: (k) => {
    ground(k)
    stream(k, OLD, 1, 0)
    hut(k, HOME.x + 12, HOME.y - 7)
    led(k, AWAY, k.at(0.6, 0.94) * 0.8)
  } },
}
