import { Screen } from '../../base/screen'
import { ground, hut, lander, landerOfSize, ring, ship, space, star, world } from '../../hints/film/cast'
import { hero, person } from '../../hints/film/figures'
import { LANDER } from '../../hints/film/film.constants'
import { Stage } from '../../hints/film/stage'
import { hull } from '../../hints/film/stationFilms'
import { CLOUD, paintCloud, STAGE } from './cloud'
import { healed, limps } from './deeds'
import { amongThem, found, sails, sewn } from '../../suit/look/scenes'
import { garden, plated, sleeps } from './subjects'

const AT = { x: 22, y: 18 } as const
const INK = [120, 150, 190] as const
const SWELLS = [0.1, 0.3, 0.6, 1] as const
const GROWS = [2, 4, 7, 10, 14, 18, 22, 27, LANDER.len] as const
const LOOKS = [8, 16, 25, LANDER.len] as const
/* Seconds from one to the next. */
const EVERY = 0.03

type Step = (k: Stage, p: Screen) => void

/* Small before large: what is painted for the first time costs the most. */
const STEPS: readonly Step[] = [
  (k) => space(k),
  (k) => world(k, AT.x, AT.y, 3, [...INK]),
  (k) => world(k, AT.x, AT.y, 9, [...INK]),
  (k) => ring(k, AT.x, AT.y, 13),
  (k) => ship(k, { ...AT, heading: 0, len: 6, fire: 1, lit: 1 }),
  (k) => ship(k, { ...AT, heading: 0, len: 13, fire: 1, lit: 1 }),
  (k) => ship(k, { ...AT, heading: -Math.PI / 2, len: 17, fire: 1, lit: 1 }),
  (k) => ground(k),
  (k) => hull(k, 0, k.s.w, 0),
  (k) => plated(k),
  (k) => garden(k),
  (k) => star(k, AT.x, AT.y, 3, [...INK]),
  (k) => hero(k, AT.x, AT.y),
  (k) => person(k, AT.x, AT.y, true),
  (k) => hut(k, AT.x, AT.y),
  (k) => limps(k),
  (k) => healed(k),
  (k) => found(k),
  (k) => amongThem(k),
  (k) => sewn(k),
  (k) => sails(k),
  (k) => sleeps(k),
  ({ s }) => s.oval(AT.x, AT.y, 4, 3, 0.7, [...INK], 0.5),
  ...GROWS.map((len): Step => (k) => landerOfSize(k, len)),
  ...(['shut', 'hurt', 'home'] as const).flatMap((look): Step[] => [...LOOKS.map((len): Step => (k) => landerOfSize(k, len, look)), (k) => lander(k, AT.x, AT.y, look)]),
  ...SWELLS.map((a): Step => ({ s }, p) => paintCloud(p, [s, s], { x: p.w / 2, y: p.h / 2 }, { x: p.w / 2, y: p.h }, a)),
  ({ s }, p) => paintCloud(p, [s, s], { x: p.w / 2, y: p.h / 2 }, { x: p.w / 2, y: p.h }, 1, 1, true),
]

/* All that his thoughts are painted with is made ahead, unseen and one small step after another, so that no frame has to wait for the first of them. */
export class Ready {
  private next = 0
  private due = 0
  private readonly stage = new Stage(STAGE)
  private readonly sheet = new Screen()

  constructor() {
    this.sheet.size(CLOUD.w * 2, CLOUD.h * 2, false)
  }

  get done(): boolean {
    return this.next >= STEPS.length
  }

  step(dt: number): void {
    this.due -= dt
    if (this.done || this.due > 0) {
      return
    }
    this.due = EVERY
    STEPS[this.next](this.stage, this.sheet)
    this.next++
  }
}
