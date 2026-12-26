import { clamp, mix, smooth, TAU, type RGB } from '../../base/math'
import type { Needs, Part } from '../../flight/needs'
import { PARTS } from '../../flight/ship.constants'
import { paintKey, roomOf, rowsAt } from '../../hints/keycap'
import { borne, gladness, ground, pool, ship, space, star, thing, world } from '../../hints/film/cast'
import { hero } from '../../hints/film/figures'
import { looks } from '../../hints/film/sky/looks'
import type { Key } from '../../hints/hints.constants'
import type { Stage } from '../../hints/film/stage'
import type { Guide, Seen } from '../answer/guide'
import type { Answer } from '../answer/answers'
import { PICTURES, type Picture } from '../answer/answer.constants'
import { SILL } from '../dash.constants'
import { airGauge, fuelGauge, hullGauge } from '../gauges'
import { rim } from '../well'
import { BITS, FILL, GOOD, LOOK, MOON, SUN_INK, WORLDS } from './card.constants'

const { from, to, y } = FILL

/* What can fill it, as he would meet it: from her window a world or the sun, on a ground the thing itself. A world here that was `seen` to have it has its own colour. */
function source(k: Stage, by: Picture, low: boolean, seen: Seen | null): void {
  if (by === 'sun') {
    star(k, from, y, 6, SUN_INK)
  } else if (by === 'bands') {
    world(k, from, y, 9, seen?.c ?? WORLDS.bands, true)
  } else if (by === 'drop' && low) {
    pool(k, from, y + 3, 10, 5)
  } else if (by === 'leaf' && low) {
    thing(k, 'green', from, y)
  } else if (by === 'plate' && low) {
    thing(k, 'iron', from, y)
  } else if (by === 'drop' || by === 'leaf' || by === 'plate') {
    world(k, from, y, 8, seen?.c ?? WORLDS[by], seen?.bands)
  }
}

/* How one finds out what helps: her light, or on a ground his, lies on something as long as the key is down. Without a key it only shows the look. */
function look(k: Stage, key: Key | null, low: boolean): void {
  const on = k.at(0.2, 0.28) * (1 - k.at(0.84, 0.9))
  const at = low ? LOOK.stone : LOOK.world
  if (low) {
    world(k, at.x, at.y, at.r, LOOK.stoneInk)
    hero(k, LOOK.pilot.x, LOOK.pilot.y)
  } else {
    world(k, at.x, at.y, at.r, LOOK.worldInk)
    ship(k, { ...LOOK.ship, heading: -0.5, len: 20 })
  }
  const { x, y: up } = low ? { x: LOOK.pilot.x + 5, y: LOOK.pilot.y - 8 } : { x: LOOK.ship.x + 8, y: LOOK.ship.y - 5 }
  looks(k, { x, y: up }, at, on)
  gladness(k, at.x, at.y, k.at(0.86, 1))
  if (key === null) {
    return
  }
  const room = roomOf(key, 'small')
  paintKey(k.s, key, 'small', { x: LOOK.key.x - Math.floor(room.w / 2), y: LOOK.key.y - Math.floor(room.h / 2), a: 1, down: on > 0.3 })
}

/* A picture twice as large. */
function twice({ s }: Stage, is: Picture, x: number, at: number, a: number, c: RGB): void {
  const { rows } = PICTURES[is]
  rows.forEach((row, j) => {
    const wide = [...row].map((q) => q + q).join('')
    rowsAt(s, [wide, wide], Math.round(x - row.length), Math.round(at - rows.length) + j * 2, c, a)
  })
}

/* Bits of it go over in an arc, or one plate of iron. */
function goes(k: Stage, by: Picture): void {
  const n = by === 'plate' ? 1 : FILL.bits
  for (let i = 0; i < n; i++) {
    const f = clamp((k.f - 0.14 - i * FILL.apart) / 0.34)
    if (f <= 0 || f >= 1) {
      continue
    }
    const x = mix(from + 4, to - 4, f)
    const at = y - 2 - Math.sin(f * Math.PI) * FILL.rise
    if (by === 'plate') {
      borne(k, 'iron', x, at)
    } else if (by in BITS) {
      const c = BITS[by as keyof typeof BITS]
      k.s.glow(x, at, 5, c, 0.5, 4)
      k.s.disc(x, at, 1, c)
    }
  }
}

/* Her real gauge as it is now, and by `up` fuller. */
function gauge({ s, t }: Stage, needs: Needs, { of, part }: Answer, up: number): void {
  if (of === 'fuel') {
    fuelGauge(s, to, y, mix(needs.shown.fuel.x, 1, up), 0, 0, t)
  } else if (of === 'air') {
    airGauge(s, to, y, mix(needs.shown.air.x, 1, up), t)
  } else if (of === 'hull') {
    const x = (k: Part): number => (k === part ? mix(needs.shown[k].x, 1, up) : needs.shown[k].x)
    const shown = Object.fromEntries(PARTS.map((k) => [k, { x: x(k) }])) as Record<Part, { x: number }>
    hullGauge(s, to, y, { shown, side: needs.side }, t)
  }
  rim(s, to, y, SILL.r, up > 0 && up < 1 ? 1 : 0, 0)
}

/* Time goes as fast as a moon goes round: near a great world hardly at all. */
function hours(k: Stage, slow: boolean): void {
  const turns = k.t * (slow ? 0.05 : 0.4)
  const a = turns * TAU
  const r = slow ? 10 : 6
  const x = k.s.w / 2
  world(k, x, y, r, WORLDS.drop)
  k.s.disc(x + Math.cos(a) * 15, y + Math.sin(a) * 15, 2, MOON)
}

interface Told {
  needs: Needs
  guide: Guide
  /* She stands on a ground. */
  low: boolean
}

/* What fills a gauge or mends a part: what helps, and it goes over. What he has not found out is not told: only the look that finds it. */
export function paintFill(k: Stage, { needs, guide, low }: Told, answer: Answer, round: number): void {
  const { of, pictures } = answer
  if (low) {
    ground(k)
  } else {
    space(k)
  }
  if (of === 'clock') {
    hours(k, pictures.includes('globe'))
    return
  }
  const helps = pictures.includes('from') ? pictures.slice(pictures.indexOf('from') + 1) : []
  const by = helps.at(round % Math.max(1, helps.length))
  if (by === undefined) {
    gauge(k, needs, answer, 0)
    twice(k, 'well', from, y, 1, GOOD)
    return
  }
  if (by === 'scan') {
    look(k, guide.key(), low)
    return
  }
  source(k, by, low, guide.where(by))
  gauge(k, needs, answer, smooth(0.42, 0.82, k.f) * (1 - smooth(0.95, 1, k.f)))
  goes(k, by)
  gladness(k, to, y, k.at(0.78, 0.94))
}
