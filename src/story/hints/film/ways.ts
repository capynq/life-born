import type { Toward } from '../cue'
import { borne, ground, hut, lander, ring, thing } from './cast'
import { HATCH } from './film.constants'
import { blaze } from './dangerFilms'
import { BORNE, hero, person } from './figures'
import { INK } from '../hints.constants'
import type { Film } from './films'
import type { Stage } from './stage'

/* The ways the keys lead him: to a thing, to the side of his ship, up her ladder; and with a load to her, to someone or to a fire. */
export type Led = 'near' | 'beside' | 'home' | 'bear' | 'bring' | 'quench' | 'seam'

interface Spot {
  x: number
  y: number
}

/* Where that stands to which he goes, and from where to where he goes; to the left is the first one mirrored. */
interface Course {
  at: Spot
  from: Spot
  to: Spot
}

type Courses = Record<'d' | 'w' | 's', Course>

const THING: Courses = {
  d: { at: { x: 46, y: 28 }, from: { x: 11, y: 32 }, to: { x: 32, y: 32 } },
  w: { at: { x: 30, y: 8 }, from: { x: 30, y: 39 }, to: { x: 30, y: 28 } },
  s: { at: { x: 30, y: 35 }, from: { x: 30, y: 15 }, to: { x: 30, y: 26 } },
}
const SHIP: Courses = {
  d: { at: { x: 36, y: 22 }, from: { x: 8, y: 37 }, to: { x: 24, y: 37 } },
  w: { at: { x: 30, y: 12 }, from: { x: 30, y: 39 }, to: { x: 30, y: 28 } },
  s: { at: { x: 38, y: 22 }, from: { x: 7, y: 17 }, to: { x: 7, y: 37 } },
}
const SOMEONE: Courses = {
  d: { at: { x: 45, y: 35 }, from: { x: 8, y: 35 }, to: { x: 27, y: 35 } },
  w: { at: { x: 40, y: 17 }, from: { x: 24, y: 39 }, to: { x: 24, y: 29 } },
  s: { at: { x: 40, y: 38 }, from: { x: 24, y: 27 }, to: { x: 24, y: 37 } },
}

const FIRE: Courses = {
  d: { at: { x: 46, y: 34 }, from: { x: 8, y: 36 }, to: { x: 26, y: 36 } },
  w: { at: { x: 42, y: 20 }, from: { x: 20, y: 39 }, to: { x: 20, y: 29 } },
  s: { at: { x: 42, y: 37 }, from: { x: 20, y: 27 }, to: { x: 20, y: 37 } },
}

const FACE = { d: 'side', w: 'back', s: 'front' } as const
const sideOf = (toward: Toward): keyof Courses => (toward === 'a' ? 'd' : toward)

/* He goes his way, `f` of it, with what he bears overhead. */
function goes(k: Stage, { from, to }: Course, f: number, laden = false): void {
  const [x, y] = [from.x + (to.x - from.x) * f, from.y + (to.y - from.y) * f]
  hero(k, x, y, { face: FACE[sideOf(k.toward)], gait: f > 0 && f < 1 ? f * 4 : 0, arms: laden })
  if (laden) {
    borne(k, k.load, x, y - BORNE)
  }
}

/* One round of such a way: the key that leads is down while he goes. */
const led = (play: (k: Stage, f: number, way: keyof Courses) => void): Film => ({ lasts: 2.8, down: [0.12, 0.72], still: [0.1, 0.8], only: (_, toward) => toward, play: (k) => {
  ground(k)
  play(k, k.at(0.12, 0.72), sideOf(k.toward))
} })

/* Where the way to her ends and her ladder begins. */
const FOOT = 0.5

export const WAYS: Record<Led, Film> = {
  near: led((k, f, way) => {
    const { at } = THING[way]
    thing(k, k.load, at.x, at.y)
    goes(k, THING[way], f)
  }),

  beside: led((k, f, way) => {
    const { at } = SHIP[way]
    lander(k, at.x, at.y, 'open')
    goes(k, SHIP[way], f)
  }),

  /* Round her one goes first: down beside her there is no ladder yet. */
  home: { lasts: 3.6, down: [0.12, 0.74], still: [0.1, 0.7], only: (f, toward) => (f < FOOT || toward === 's' ? toward : 'w'), play: (k) => {
    const way = sideOf(k.toward)
    const course = SHIP[way]
    const { at, from } = course
    const climbs = way !== 's'
    const up = climbs ? k.at(FOOT, 0.74) : 0
    ground(k)
    lander(k, at.x, at.y, k.f < 0.82 || !climbs ? 'open' : 'home')
    if (up > 0 && up < 1) {
      hero(k, at.x, at.y + 15 - up * 6, { face: 'back' })
    } else if (up === 0) {
      goes(k, climbs ? { at, from, to: { x: at.x, y: at.y + 15 } } : course, k.at(0.12, climbs ? FOOT : 0.74))
    }
  } },

  bear: led((k, f, way) => {
    const { at } = SHIP[way]
    lander(k, at.x, at.y, 'open')
    ring(k, at.x + HATCH.x, at.y + HATCH.y)
    goes(k, SHIP[way], f, true)
  }),

  /* To where the gap in her glows. */
  seam: led((k, f, way) => {
    const { at } = SHIP[way]
    const [x, y] = [at.x - 6, at.y + 2]
    lander(k, at.x, at.y, 'open')
    k.s.disc(x, y, 2 + Math.sin(k.t * 7) * 0.5, INK.lit, 0.8)
    ring(k, x, y)
    goes(k, SHIP[way], f)
  }),

  bring: led((k, f, way) => {
    const { at } = SOMEONE[way]
    hut(k, at.x + 10, at.y - 9)
    person(k, at.x, at.y, true)
    goes(k, SOMEONE[way], f, true)
  }),

  quench: led((k, f, way) => {
    const { at } = FIRE[way]
    hut(k, at.x, at.y)
    blaze(k, at, 1)
    goes(k, FIRE[way], f, true)
  }),
}
