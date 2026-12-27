import { hash } from '../../base/math'
import { FLAME } from '../../hands/things/inks.constants'
import { paintSmall } from '../../station/look/small'
import { gladness, ore, ring, ship, space } from './cast'
import { hero } from './figures'
import { CORD, DECK, ROPE, STAR, WARM } from './film.constants'
import type { Film } from './films'
import type { Stage } from './stage'

/* The same acts out on a station, where he is seen from the side, has next to no weight, and what he takes comes along on a cord. */
export type Moored = 'hullNear' | 'hullShip' | 'mast' | 'hullTake' | 'hullOut' | 'hullBoard' | 'hullStow' | 'hullSpring' | 'hullOver' | 'rod' | 'plate' | 'hullLine' | 'hullSteer'

interface Spot {
  x: number
  y: number
}

const { top: TOP, plates: PLATES, edge: EDGE, rust: RUST } = DECK
const FEET = TOP - 1
const SHIP: Spot = { x: 45, y: TOP - 15 }
const arc = (f: number): number => Math.sin(f * Math.PI)

/* Plates of a hull from a corner on, its lit edge above. */
export function hull({ s }: Stage, x0: number, x1: number, y0: number): void {
  for (let j = Math.max(0, y0); j < s.h; j++) {
    for (let i = Math.max(0, x0); i < Math.min(s.w, x1); i++) {
      const seam = (i - x0) % 12 === 11 || (j - y0) % 8 === 7
      const v = hash(Math.floor((i - x0) / 12) + Math.floor((j - y0) / 8) * 17, 5)
      s.ink(i, j, j === y0 ? EDGE : seam ? PLATES[0] : v > 0.78 ? RUST : PLATES[v > 0.4 ? 2 : 1])
    }
  }
}

/* The dark, and under him the station; `gap` is where there is none of it. */
function deck(k: Stage, gap: readonly [number, number] | null = null): void {
  space(k)
  hull(k, 0, gap?.[0] ?? k.s.w, TOP)
  if (gap !== null) {
    hull(k, gap[1], k.s.w, TOP)
  }
}

const load = (k: Stage, x: number, y: number, turn = 0): void => (k.bears === 'small' ? paintSmall(k.s, x, y, 1, 0) : ore(k, k.bears, x, y, turn))

const berthed = (k: Stage, home = false): void => {
  ship(k, { ...SHIP, heading: -Math.PI / 2, len: 29 })
  if (home) {
    k.s.glow(SHIP.x, SHIP.y - 4, 12, WARM, 0.8, 5)
  }
}

/* What he has comes along behind him. */
function towed(k: Stage, him: Spot, at: Spot = { x: him.x - 12, y: him.y - 14 }): void {
  k.s.stroke(him.x, him.y - 9, at.x, at.y, CORD, 0.6)
  load(k, at.x, at.y, Math.sin(k.t) * 0.3)
}

/* It goes from the cord to its place. */
function sets(k: Stage, him: Spot, to: Spot, from: number, till: number): void {
  const f = k.at(from, till)
  const x = him.x - 12
  const y = him.y - 14
  if (f === 0) {
    towed(k, him)
  } else if (f < 1) {
    load(k, x + (to.x - x) * f, y + (to.y - y) * f - arc(f) * 7, f)
  }
}

const walks = (k: Stage, x: number, f: number, left = false): void => hero(k, x, FEET, { left, gait: f > 0 && f < 1 ? f * 4 : 0 })

/* One round of a way: the key that leads is down while he goes. */
const led = (play: Film['play'], key?: 'w'): Film => ({ lasts: 2.8, down: [0.12, 0.72], still: [0.1, 0.8], only: (_, toward) => key ?? toward, play })

const POLE = { x: 34, tip: 5 } as const
/* A mast's end over a gap, and he swings below it from one side to the other. */
const SWUNG = { top: { x: 29, y: 6 }, from: 9, to: 49, short: 6 } as const
const SIDE = { x: 33, gap: { x0: 40, y0: 10, x1: 52, y1: 22 } } as const

/* A leap, `up` of it done: how he holds himself. */
function leaps(k: Stage, from: number, to: number, high: number): void {
  const up = (k.f - 0.44) / 0.4
  const air = up > 0 && up < 1
  hero(k, from + (up > 0 ? Math.min(1, up) * (to - from) : 0), FEET - (air ? arc(up) * high : 0), { springs: true, lift: air ? (0.5 - up) * 200 : undefined, bent: k.down || (up >= 1 && up < 1.2) })
  if (k.mouse) {
    const f = k.down ? k.held : 0
    const y = FEET - 9
    if (k.down) {
      k.s.stroke(from, y, from - f * 9, y + f * 8, WARM, 0.9)
    }
    k.hand(from, y, -f * 9, f * 8)
  }
}

export const STATION: Record<Moored, Film> = {
  hullNear: led((k) => {
    const f = k.at(0.12, 0.72)
    deck(k)
    load(k, 48, FEET - 12 + Math.sin(k.t * 1.6), Math.sin(k.t) * 0.3)
    walks(k, 10 + f * 24, f)
  }),

  hullShip: led((k) => {
    const f = k.at(0.12, 0.72)
    deck(k)
    berthed(k)
    walks(k, 7 + f * 22, f)
  }),

  mast: led((k) => {
    const f = k.at(0.12, 0.72)
    deck(k)
    for (let y = 0; y < TOP; y++) {
      k.s.ink(POLE.x, y, EDGE)
      k.s.ink(POLE.x + 1, y, PLATES[y % 5 === 0 ? 2 : 0])
    }
    hero(k, POLE.x - 1, FEET - f * 13, { face: 'back', gait: f > 0 && f < 1 ? f * 5 : 0 })
  }, 'w'),

  hullTake: { lasts: 3, down: [0.26, 0.38], still: [0.2, 0.8], play: (k) => {
    const f = k.at(0.34, 0.66)
    const him = { x: 24, y: FEET }
    const lay = { x: 45, y: FEET - 11 + Math.sin(k.t * 1.6) }
    deck(k)
    hero(k, him.x, him.y)
    if (f === 0) {
      load(k, lay.x, lay.y, Math.sin(k.t) * 0.3)
    } else {
      towed(k, him, { x: lay.x + (him.x - 12 - lay.x) * f, y: lay.y + (him.y - 14 - lay.y) * f - arc(f) * 13 })
    }
    k.hand(45, FEET - 11)
  } },

  hullOut: { lasts: 3.4, down: [0.16, 0.28], still: [0.12, 0.8], play: (k) => {
    const f = k.at(0.36, 0.9)
    deck(k)
    berthed(k, k.f < 0.32)
    if (k.f > 0.32) {
      walks(k, SHIP.x - 8 - f * 27, f, true)
    }
    k.hand(SHIP.x, SHIP.y)
  } },

  hullBoard: { lasts: 3.6, down: [0.16, 0.26], still: [0.2, 0.86], play: (k) => {
    const f = k.at(0.26, 0.7)
    deck(k)
    if (f < 1) {
      walks(k, 8 + f * (SHIP.x - 10), f)
    }
    berthed(k, f === 1)
    k.hand(SHIP.x, SHIP.y)
  } },

  hullStow: { lasts: 3.4, down: [0.28, 0.4], still: [0.2, 0.8], play: (k) => {
    deck(k)
    berthed(k)
    hero(k, 24, FEET)
    sets(k, { x: 24, y: FEET }, SHIP, 0.4, 0.66)
    gladness(k, SHIP.x, SHIP.y, (k.f - 0.66) / 0.26)
    k.hand(SHIP.x, SHIP.y)
  } },

  hullSpring: { lasts: 2.8, down: [0.16, 0.42], still: [0.32, 0.62], play: (k) => {
    deck(k)
    leaps(k, 17, 43, 15)
  } },

  hullOver: { lasts: 3, down: [0.14, 0.42], still: [0.32, 0.62], only: (_, toward) => toward, play: (k) => {
    deck(k, [21, 40])
    leaps(k, 13, 48, 14)
  } },

  hullLine: { lasts: 3.4, down: [0.16, 0.66], still: [0.36, 0.56], play: (k) => {
    const { top, from, to, short } = SWUNG
    const [flies, f] = [k.at(0.16, 0.28), k.at(0.3, 0.68)]
    const [dx, dy] = [from - top.x, FEET - 9 - top.y]
    const a = Math.atan2(dx, dy) * (1 - 2 * f)
    const r = Math.hypot(dx, dy) - arc(f) * short
    const him = f < 1 ? { x: top.x + Math.sin(a) * r, y: top.y + Math.cos(a) * r + 9 } : { x: to, y: FEET }
    const tip = { x: from + (top.x - from) * flies, y: FEET - 9 + (top.y - FEET + 9) * flies }
    deck(k, [17, 41])
    for (let y = 0; y <= top.y; y++) {
      k.s.ink(top.x, y, EDGE)
      k.s.ink(top.x + 1, y, PLATES[y % 5 === 0 ? 2 : 0])
    }
    if (flies > 0 && f < 1) {
      k.s.stroke(him.x, him.y - 13, tip.x, tip.y, ROPE)
    }
    if (flies < 1) {
      ring(k, top.x, top.y, 5)
    }
    const hangs = f > 0 && f < 1
    hero(k, him.x, him.y, { arms: hangs, lift: hangs ? (0.5 - f) * 160 : undefined, bent: f >= 1 && k.f < 0.76 })
  } },

  /* The small one has him on its cord; the key goes down, and they come round to his ship. */
  hullSteer: { lasts: 3.4, down: [0.3, 0.62], still: [0.36, 0.7], only: (_, toward) => toward, play: (k) => {
    const [comes, turns] = [k.at(0, 0.36), k.at(0.36, 0.86)]
    const one = { x: 8 + comes * 10 + turns * 20, y: 5 + comes * 2 + arc(turns) * 3 }
    const him = { x: one.x - 9 + turns * 6, y: one.y + 18 + turns * 9 }
    deck(k)
    berthed(k, turns === 1)
    if (k.f > 0.3) {
      ring(k, SHIP.x - 14, FEET - 4, 5)
    }
    k.s.stroke(one.x, one.y, him.x, him.y - 9, CORD, 0.8)
    paintSmall(k.s, one.x, one.y, 1, 1)
    hero(k, him.x, Math.min(FEET, him.y), { lift: turns < 1 ? 60 * (1 - turns) : undefined })
  } },

  rod: { lasts: 3.6, down: [0.28, 0.4], still: [0.2, 0.84], play: (k) => {
    const him = { x: 22, y: FEET }
    const at = { x: 47, y: 15 }
    const lit = k.at(0.66, 0.74)
    deck(k)
    k.s.stroke(34, TOP - 1, at.x - 4, at.y + 3, EDGE, 1)
    k.s.stroke(38, TOP - 12, 45, TOP - 7, PLATES[2], 1)
    hero(k, him.x, him.y)
    if (lit === 0) {
      ring(k, at.x, at.y)
      sets(k, him, at, 0.4, 0.66)
    } else {
      load(k, at.x, at.y)
      k.s.glow(at.x, at.y, 9, FLAME, 0.8 * lit, 5)
      for (let n = 0; n < 40; n++) {
        const a = (n / 40) * Math.PI * 2
        const r = 5 + ((k.f - 0.66) / 0.34) * 17
        k.s.ink(at.x + Math.cos(a) * r, at.y + Math.sin(a) * r, STAR, 0.5 * (1 - k.at(0.8, 1)))
      }
    }
    k.hand(at.x, at.y)
  } },

  plate: { lasts: 3.4, down: [0.28, 0.4], still: [0.2, 0.84], play: (k) => {
    const { x0, y0, x1, y1 } = SIDE.gap
    const at = { x: (x0 + x1) / 2, y: (y0 + y1) / 2 }
    const sits = k.f > 0.66
    deck(k)
    hull(k, SIDE.x, k.s.w, 3)
    for (let j = y0; j < y1; j++) {
      for (let i = x0; i < x1; i++) {
        const rim = i === x0 || j === y0 || i === x1 - 1 || j === y1 - 1
        k.s.ink(i, j, sits ? (rim ? FLAME : EDGE) : DECK.hollow, 1)
      }
    }
    if (!sits) {
      ring(k, at.x, at.y, 10)
    }
    hero(k, 21, FEET)
    sets(k, { x: 21, y: FEET }, at, 0.4, 0.66)
    gladness(k, at.x, at.y, (k.f - 0.68) / 0.26)
    k.hand(at.x, at.y)
  } },
}
