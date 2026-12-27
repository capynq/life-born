import { TAU } from '../../base/math'
import { FAR_INK } from '../../paint/space'
import { paintChart } from '../../dash/chart/paintChart'
import { paintWay } from '../../land/view/hints'
import type { Act, Toward } from '../cue'
import { COMES, type Key } from '../hints.constants'
import { borne, flame, gap, gladness, ground, hut, lander, ore, pool, ring, round, ship, sign, space, star, stone, thing, world } from './cast'
import { seam } from './closeUp'
import { BORNE, hero, person } from './figures'
import { DANGER } from './dangerFilms'
import { DEAD, type Dead } from './dead/deadFilms'
import { RIVER, type Turned } from '../../river/hints/films'
import { BORNE_ON } from '../../beasts/hints/film'
import { MENDS, TENDS } from '../../hurt/hints/film'
import { LUNGES } from '../../hunters/hints/film'
import { LEAPS_ON } from '../../rod/hints/film'
import { SWINGS } from '../../land/line/hints/film'
import { BRAKES } from './sky/brake'
import { DOCKS } from './sky/dock'
import { looks } from './sky/looks'
import { SKIM } from './sky/skim'
import { CORD, FLAT, HATCH, ROUNDS, STAR, STARS, WARM, WOUND } from './film.constants'
import type { Stage } from './stage'
import { STATION, type Moored } from './stationFilms'
import { WAYS, type Led } from './ways'

/* An act that looks another way where it is done elsewhere: from far off, from the air, on a station, in a dead one, by fire, or by going aboard first. */
export type Variant = 'aboard' | 'down' | 'sweep' | Led | Moored | Dead | Turned | 'tended'

export interface Film {
  /* Seconds of one round. */
  lasts: number
  /* From which share of it to which the key is down. */
  down: readonly [number, number]
  /* The same where the mouse draws it there. */
  pulls?: readonly [number, number]
  /* The two moments that tell it when nothing may move. */
  still: readonly [number, number]
  /* Which of several keys it is just now, where `toward` leads there. */
  only?: (f: number, toward: Toward) => Key
  play: (k: Stage) => void
}

const arc = (f: number): number => Math.sin(f * Math.PI)
const OCEAN = FAR_INK.temperate

/* He has a thing overhead, and it goes from his hands to a place. */
function brings(k: Stage, x: number, to: { x: number; y: number }, from = 0.42, till = 0.68): void {
  const f = k.at(from, till)
  hero(k, x, 35, { arms: f === 0 })
  if (f < 1) {
    borne(k, k.load, x + (to.x - x) * f, 35 - BORNE + (to.y - 35 + BORNE) * f - arc(f) * 5)
  }
}

/* So he brings it to her: a key sends it there, and the pointer draws it all the way. */
function bringsHer(k: Stage, to: { x: number; y: number }): void {
  const [x, y, f] = [9, 35 - BORNE, k.at(0.42, 0.68)]
  brings(k, x, to)
  gladness(k, to.x, to.y, (k.f - 0.68) / 0.26)
  if (k.draws) {
    k.hand(x, y, (to.x - x) * f, (to.y - y) * f)
  } else {
    k.hand(to.x, to.y)
  }
}

export const FILMS: Record<Act | Variant, Film> = {
  dock: DOCKS,
  brake: BRAKES,
  steer: STATION.hullSteer,
  line: SWINGS,
  shock: LEAPS_ON,
  aside: LUNGES,
  mend: MENDS,
  tended: TENDS,
  reel: STATION.hullTake,
  lead: RIVER.thaw,

  light: { lasts: 3.2, down: [0.22, 0.8], still: [0.1, 0.6], play: (k) => {
    const goes = k.at(0.3, 0.95)
    space(k, goes * 40)
    ship(k, { x: 17 + goes * 34, y: 20, heading: 0, len: 27, fire: k.at(0.22, 0.34) * (1 - k.at(0.8, 0.9)) })
  } },

  go: { lasts: 3.8, down: [0.08, 0.86], still: [0.2, 0.66], only: (f) => (f < 0.36 ? 'd' : 'w'), play: (k) => {
    const f = k.at(0.42, 0.94)
    space(k, f * 6)
    world(k, 44, 14, 8, OCEAN)
    ring(k, 44, 14, 12)
    ship(k, { x: 13 + f * 25, y: 31 - f * 14, heading: -0.49 - 1.08 * (1 - k.at(0.12, 0.36)), len: 20 - f * 12, fire: k.at(0.38, 0.46) * (1 - k.at(0.82, 0.9)) })
    k.hand(46, 14)
  } },

  visit: { lasts: 3.6, down: [0.2, 0.32], still: [0.24, 0.66], play: (k) => {
    const f = k.at(0.42, 0.92)
    ground(k)
    hut(k, 50, 18)
    lander(k, 17 + f * 15, 30 - f * 2, 'shut', k.at(0.3, 0.45) * 9, k.at(0.28, 0.4))
    k.hand(51, 11)
  } },

  land: { lasts: 4, down: [0.16, 0.26], still: [0.2, 0.86], play: (k) => {
    if (k.f < 0.48) {
      const f = k.at(0.26, 0.48)
      space(k)
      world(k, 34, 27, 25, OCEAN)
      ship(k, { x: 14 + f * 18, y: 10 + f * 14, heading: 0.66, len: 19 - f * 13, fire: 0.4 })
      k.hand(36, 28)
      return
    }
    const up = 1 - k.at(0.48, 0.82)
    ground(k)
    lander(k, 30, 26, 'shut', up * 26, k.f < 0.84 ? 1 : 0)
  } },

  down: { lasts: 3.2, down: [0.2, 0.32], still: [0.22, 0.86], play: (k) => {
    const f = k.at(0.3, 0.55)
    ground(k)
    lander(k, 18 + f * 14, 28, 'shut', 11 * (1 - k.at(0.55, 0.85)), k.f < 0.87 ? 1 : 0)
    k.hand(33, 30)
  } },

  walk: { lasts: 4.4, down: [0, 1], still: [0.12, 0.62], only: (f) => (['d', 's', 'a', 'w'] as const)[Math.floor(f * 4) % 4], play: (k) => {
    const leg = Math.floor(k.f * 4) % 4
    const q = k.f * 4 - leg
    const [x, y] = [[q, 0], [1, q], [1 - q, 1], [0, 1 - q]][leg]
    ground(k)
    for (let n = 1; n < 9; n++) {
      const back = (((k.f * 4 - n * 0.16) % 4) + 4) % 4
      const l = Math.floor(back)
      const [a, b] = [[back - l, 0], [1, back - l], [4 - back - 1, 1], [0, 4 - back]][l]
      k.s.ink(15 + a * 28 + (n % 2) * 2, 22 + b * 13, [30, 24, 38], 0.7 - n * 0.07)
    }
    hero(k, 16 + x * 28, 22 + y * 13, { face: (['side', 'front', 'side', 'back'] as const)[leg], left: leg === 2, gait: q * 2 })
  } },

  ...WAYS,
  ...DANGER,
  ...DEAD,
  ...SKIM,
  ...RIVER,
  ...STATION,
  ...BORNE_ON,

  take: { lasts: 3, down: [0.26, 0.38], still: [0.2, 0.75], play: (k) => {
    const f = k.at(0.34, 0.6)
    ground(k)
    hero(k, 20, 35, { arms: f > 0.4 })
    if (f === 0) {
      thing(k, k.load, 41, 29, Math.sin(k.t * 3.4) + 1)
    } else {
      borne(k, k.load, 41 - f * 21, 29 - f * (BORNE - 6) - arc(f) * 5)
    }
    k.hand(41, 29)
  } },

  scoop: { lasts: 3, down: [0.26, 0.38], still: [0.2, 0.75], play: (k) => {
    const f = k.at(0.34, 0.62)
    ground(k)
    pool(k, 44, 30, 14, 7)
    hero(k, 19, 35, { arms: f > 0.4 })
    if (f > 0) {
      borne(k, k.load, 42 - f * 23, 30 - f * (BORNE - 5) - arc(f) * 5)
    } else {
      ring(k, 43, 30, 5, [214, 244, 255])
    }
    k.hand(43, 30)
  } },

  set: { lasts: 3.4, down: [0.28, 0.4], pulls: [0.28, 0.7], still: [0.2, 0.8], play: (k) => {
    const done = k.f > 0.68
    const at = { x: 37 + WOUND.x, y: 24 + WOUND.y }
    ground(k)
    lander(k, 37, 24, done ? 'open' : 'hurt')
    if (!done) {
      ring(k, at.x, at.y)
    }
    bringsHer(k, at)
  } },

  stow: { lasts: 3.4, down: [0.28, 0.4], pulls: [0.28, 0.7], still: [0.2, 0.8], play: (k) => {
    const at = { x: 37 + HATCH.x, y: 24 + HATCH.y }
    ground(k)
    lander(k, 37, 24, k.f < 0.74 ? 'open' : 'shut')
    if (k.f < 0.66) {
      ring(k, at.x, at.y)
    }
    bringsHer(k, at)
  } },

  weld: { lasts: 4.6, down: [0.12, 0.86], still: [0.3, 0.92], play: (k) => {
    const at = seam(k)
    if (k.down) {
      flame(k, 3, 39, at.x, at.y)
    }
    if (k.mouse) {
      k.hand(at.x, at.y)
    }
  } },

  give: { lasts: 3.8, down: [0.22, 0.34], still: [0.2, 0.8], play: (k) => {
    const has = k.f > 0.62
    const { makes } = k
    ground(k)
    hut(k, 53, 26)
    person(k, 43, 35 - (has ? Math.round(Math.abs(Math.sin((k.f - 0.62) * 22)) * 3) : 0), true, has ? makes : null)
    brings(k, 14, { x: 43, y: 15 }, 0.34, 0.62)
    if (has && makes !== null) {
      sign(k, COMES[makes], 43, 10 - k.at(0.62, 0.72) * 3)
    } else if (has) {
      borne(k, k.load, 43, 15)
    }
    gladness(k, 43, 18, (k.f - 0.62) / 0.3)
    if (!has) {
      k.hand(43, 26)
    }
  } },

  lay: { lasts: 2.8, down: [0.28, 0.4], still: [0.2, 0.75], play: (k) => {
    const f = k.at(0.36, 0.6)
    ground(k)
    hero(k, 20, 34, { arms: f < 0.3 })
    if (f < 1) {
      borne(k, k.load, 20 + f * 20, 34 - BORNE + f * (BORNE - 4) - arc(f) * 3)
    } else {
      thing(k, k.load, 40, 30)
    }
    k.hand(40, 30)
  } },

  aboard: { lasts: 3.8, down: [0.16, 0.26], still: [0.2, 0.55], play: (k) => {
    const f = k.at(0.26, 0.68)
    ground(k)
    lander(k, 36, 22, k.f < 0.78 ? 'open' : 'home')
    if (k.f < 0.7) {
      hero(k, 24 + f * 12, 37 - k.at(0.6, 0.7) * 6, { face: k.f > 0.58 ? 'back' : 'side', gait: f > 0 && f < 1 ? f * 2.2 : 0 })
    }
    k.hand(37, 18)
  } },

  out: { lasts: 3.4, down: [0.16, 0.28], still: [0.12, 0.8], play: (k) => {
    const f = k.at(0.44, 0.92)
    ground(k)
    lander(k, 36, 21, k.f < 0.3 ? 'home' : 'open')
    if (k.f > 0.36) {
      hero(k, 36 - f * 24, 31 + k.at(0.36, 0.5) * 6, { face: k.f < 0.5 ? 'front' : 'side', left: true, gait: f > 0 && f < 1 ? f * 5 : 0 })
    }
    k.hand(36, 28)
  } },

  sleep: { lasts: 5.2, down: [0.14, 0.88], still: [0.08, 0.6], play: (k) => {
    const day = k.at(0.2, 0.86) * 3
    const turn = (day % 1) * TAU
    const night = Math.max(0, -Math.cos(turn))
    ground(k)
    lander(k, 29, 29, k.f < 0.14 ? 'shut' : 'home')
    const { s } = k
    for (let j = 0; j < s.h; j++) {
      for (let i = 0; i < s.w; i++) {
        s.ink(i, j, [10, 12, 44], night * (Math.hypot(i - 33, j - 24) < 12 ? 0.25 : 0.62))
      }
    }
    const [x, y] = [29 - Math.sin(turn) * -25, 30 - Math.cos(turn) * 24]
    star(k, x, y, 3, WARM)
    const [mx, my] = [29 - Math.sin(turn) * 25, 30 + Math.cos(turn) * 24]
    s.disc(mx, my, 3, [214, 222, 246])
    s.disc(mx + 2, my - 1, 2, [24, 26, 58])
    k.hand(33, 24)
  } },

  lift: { lasts: 3.8, down: [0.16, 0.8], still: [0.1, 0.72], only: () => 'd', play: (k) => {
    const over = k.at(0.18, 0.92) ** 1.4
    ground(k)
    pool(k, 34, 31, 13, 8)
    lander(k, 11 + over * 40, 29, 'shut', k.at(0.16, 0.4) * 12, k.at(0.12, 0.22))
  } },

  rise: { lasts: 3.2, down: [0.2, 0.32], still: [0.12, 0.72], play: (k) => {
    ground(k)
    lander(k, 30, 29, 'shut', k.at(0.34, 1) ** 2 * 34, k.at(0.26, 0.4))
    if (k.f < 0.4) {
      paintWay(k.s, 30, 10, -1, k.t)
    }
    k.hand(30, 7)
  } },

  scan: { lasts: 3.4, down: [0.18, 0.86], still: [0.1, 0.7], play: (k) => {
    const on = k.at(0.18, 0.26) * (1 - k.at(0.86, 0.92))
    ground(k)
    thing(k, k.load, 43, 29)
    hero(k, 13, 35)
    looks(k, { x: 18, y: 27 }, { x: 43, y: 29, r: 9 }, on)
    k.hand(43, 29)
  } },

  sweep: { lasts: 3.4, down: [0.18, 0.86], still: [0.1, 0.7], play: (k) => {
    const on = k.at(0.18, 0.26) * (1 - k.at(0.86, 0.92))
    /* The button that looks sends her there as well. */
    const goes = k.mouse ? k.at(0.24, 0.94) * 7 : 0
    space(k, goes)
    world(k, 43, 16, 12, OCEAN)
    ship(k, { x: 11 + goes, y: 31 - goes * 0.45, heading: -0.42, len: 20, fire: goes > 0 ? 0.6 * (1 - k.at(0.86, 0.94)) : 0 })
    looks(k, { x: 19 + goes, y: 27 - goes * 0.45 }, { x: 43, y: 16, r: 12 }, on)
    k.hand(43, 16)
  } },

  spring: { lasts: 2.8, down: [0.16, 0.4], still: [0.32, 0.6], play: (k) => {
    const up = (k.f - 0.42) / 0.36
    const air = up > 0 && up < 1
    const x = 17 + (up > 0 ? Math.min(1, up) * 25 : 0)
    ground(k)
    hero(k, x, 36 - (air ? arc(up) * 15 : 0), { springs: true, lift: air ? (0.5 - up) * 200 : undefined, bent: k.down || (up >= 1 && up < 1.2) })
    pulls(k, 17, 24)
  } },

  over: { lasts: 3, down: [0.14, 0.44], still: [0.36, 0.64], only: (_, toward) => toward, play: (k) => {
    const up = (k.f - 0.46) / 0.36
    const air = up > 0 && up < 1
    const f = up > 0 ? Math.min(1, up) : 0
    const pose = { springs: true, lift: air ? (0.5 - up) * 200 : undefined, bent: k.down || (up >= 1 && up < 1.2) }
    ground(k)
    if (k.toward === 'w' || k.toward === 's') {
      const [from, to] = k.toward === 'w' ? [38, 18] : [18, 38]
      gap(k, 20, 29, true)
      hero(k, 29, from + f * (to - from) - (air ? arc(up) * 6 : 0), { ...pose, face: k.toward === 'w' ? 'back' : 'front' })
      return
    }
    gap(k, 20, 40)
    hero(k, 13 + f * 35, 36 - (air ? arc(up) * 15 : 0), pose)
    pulls(k, 13, 24)
  } },

  whole: { lasts: 3.8, down: [0.2, 0.62], still: [0.08, 0.86], only: () => 'minus', play: (k) => {
    const f = k.at(0.22, 0.66)
    const near = 1 - f
    const z = 6 ** near
    const [, home] = ROUNDS
    const [i, j] = [Math.cos(home.a) * home.r, Math.sin(home.a) * home.r * FLAT]
    const at = { x: 29 + i * f + 13 * near, y: 20 + j * f - 6 * near }
    const [x, y] = [at.x - i * z, at.y - j * z]
    space(k)
    ROUNDS.forEach(({ r, a, s, is }) => {
      round(k, x, y, r * z, 0.7 * f)
      world(k, x + Math.cos(a) * r * z, y + Math.sin(a) * r * z * FLAT, s * (1 + 4.5 * near), FAR_INK[is])
    })
    star(k, x, y, 3, WARM, f)
    ship(k, { x: at.x - 5 - 20 * near, y: at.y + 4 + 9 * near, heading: -0.5, len: 5 + 14 * near })
    if (f > 0.9) {
      ring(k, at.x - 5, at.y + 4, 5)
    }
  } },

  map: { lasts: 3.8, down: [0.22, 0.34], still: [0.27, 0.86], play: (k) => {
    const f = k.at(0.36, 0.72)
    const near = 1 - f
    space(k)
    if (f < 0.8) {
      world(k, 29 + 17 * near, 20 - 9 * near, 1 + 9 * near, OCEAN)
    }
    STARS.forEach(([x, y, r, c]) => {
      const far = 1 + near * 4
      star(k, 29 + (x - 29) * far, 20 + (y - 20) * far, r, c, f)
    })
    ship(k, { x: 29 - 17 * near, y: 20 - 9 * near, heading: 0.1, len: 3 + 14 * near })
    if (f > 0.9) {
      ring(k, 29, 20, 5)
    }
    paintChart(k.s, 29, 27 + Math.round(f * 26), k.at(0.2, 0.26))
    k.hand(29, 27)
  } },

  leap: { lasts: 3.6, down: [0.2, 0.62], still: [0.45, 0.72], play: (k) => {
    const f = k.at(0.62, 0.78)
    space(k)
    STARS.forEach(([x, y, r, c]) => star(k, x, y, r, c, 0.8))
    const [x, y] = [12 + f * 32, 31 - f * 18]
    if (f > 0 && f < 1) {
      k.s.beam(12, 31, x, y, [200, 224, 255], 0.9)
    }
    ship(k, { x, y, heading: -0.5, len: 14, fire: k.down ? k.held : 0, lit: k.down ? k.held * 0.8 : 0 })
    if (k.down) {
      charge(k, 46, 12, 7, k.held)
    }
    gladness(k, 46, 12, (k.f - 0.76) / 0.2)
    k.hand(46, 12)
  } },

  read: { lasts: 3.6, down: [0.18, 0.8], still: [0.1, 0.75], play: (k) => {
    const on = k.at(0.18, 0.28) * (1 - k.at(0.8, 0.88))
    const f = k.at(0.35, 0.65)
    space(k)
    ship(k, { x: 9, y: 32, heading: -0.4, len: 13 })
    star(k, 40, 17, 3, WARM)
    looks(k, { x: 14, y: 29 }, { x: 40, y: 17, r: 5 }, on)
    for (const [n, r] of [7, 11, 16].entries()) {
      for (let a = 0; a < 44; a++) {
        k.s.add(40 + Math.cos((a / 44) * TAU) * r, 17 + Math.sin((a / 44) * TAU) * r * 0.7, 150, 220, 240, f * (a % 2 === 0 ? 0.5 : 0.2))
      }
      const a = k.t * (0.9 - n * 0.2) + n * 2.2
      k.s.disc(40 + Math.cos(a) * r, 17 + Math.sin(a) * r * 0.7, n === 1 ? 2 : 1, n === 1 ? OCEAN : n === 0 ? FAR_INK.lava : FAR_INK['gas-giant'], f)
    }
    k.hand(40, 17)
  } },

  melt: { lasts: 4.2, down: [0.12, 0.7], still: [0.35, 0.86], play: (k) => {
    const [x, y] = [38, 27]
    const f = k.at(0.72, 0.95)
    const turn = -2.4 + k.held * 5.4
    k.s.px32.fill(0xff181010)
    stone(k, 24, { x, r: 10 })
    ore(k, 'lump0', x - f * 3, y - f * 14, f * 0.8)
    if (k.f < 0.72) {
      for (let a = 0; a < 40; a++) {
        const b = -2.4 + (a / 40) * 5.4
        const done = k.f > 0.12 && b < turn
        k.s.ink(x + Math.cos(b + TAU / 2) * 13, y + Math.sin(b + TAU / 2) * -13, done ? [255, 190, 96] : [40, 26, 30])
      }
    }
    hero(k, 10, 23, { face: 'side' })
    const at = { x: x + Math.cos(turn + TAU / 2) * 13, y: y - Math.sin(turn + TAU / 2) * 13 }
    if (k.down) {
      flame(k, 16, 13, at.x, at.y)
    }
    k.hand(at.x, at.y)
  } },

  haul: { lasts: 3.4, down: [0.2, 0.82], still: [0.14, 0.7], play: (k) => {
    const f = k.at(0.22, 0.82)
    const y = 36 - f * 20
    space(k)
    k.s.stroke(30, 13, 30, y - 4, CORD, 0.9)
    if (k.f < 0.84) {
      ore(k, 'ore', 30, y)
    }
    ship(k, { x: 30, y: 9, heading: 0, len: 28 })
    gladness(k, 30, 12, (k.f - 0.82) / 0.17)
    k.hand(30, 9)
  } },

  cling: { lasts: 2.8, down: [0.2, 0.86], still: [0.1, 0.6], play: (k) => {
    const shakes = k.f > 0.3 && k.f < 0.86 ? Math.round(Math.sin(k.t * 16)) : 0
    k.s.px32.fill(0xff181010)
    stone(k, 30 + shakes)
    for (let n = 0; n < 5; n++) {
      const x = 62 - (((k.f * 2.4 + n * 0.21) % 1) * 70)
      k.s.beam(x, 5 + n * 5, x + 9, 4 + n * 5, STAR, 0.4)
      k.s.disc(x, 5 + n * 5, 1, [150, 128, 124])
    }
    hero(k, 29, 30 + shakes, { face: 'front', bent: k.down })
    if (k.down) {
      ring(k, 29, 30 + shakes, 9)
    }
  } },
}

/* He is taken hold of and drawn back like a bow; the pointer goes with the hand. */
function pulls(k: Stage, x: number, y: number): void {
  if (!k.mouse) {
    return
  }
  const f = k.down ? k.held : 0
  if (k.down) {
    k.s.stroke(x, y, x - f * 9, y + f * 9, WARM, 0.9)
  }
  k.hand(x, y, -f * 9, f * 9)
}

/* A ring that closes while a button is held. */
function charge({ s }: Stage, x: number, y: number, r: number, f: number): void {
  for (let a = 0; a < 48; a++) {
    const b = (a / 48) * TAU - TAU / 4
    s.ink(x + Math.cos(b) * r, y + Math.sin(b) * r, a / 48 < f ? WARM : [70, 76, 110])
  }
}
