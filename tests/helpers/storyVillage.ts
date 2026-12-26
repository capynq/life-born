import { bakeGround } from '../../src/story/land/ground/bakeGround'
import { FORE } from '../../src/story/land/ground/ground.constants'
import { Here } from '../../src/story/land/here'
import { MAP } from '../../src/story/land/spot'
import { Tracks } from '../../src/story/land/view/tracks'
import type { Thing } from '../../src/story/hands/things/load'
import type { Guests } from '../../src/story/village/folk/day/day'
import { Folk } from '../../src/story/village/folk/folk'
import type { Giftbook } from '../../src/story/village/gifts'
import { samplePlanet } from '../../src/surface'
import { guestsOf } from './storyFolk'
import { farming, greenPrep, peopleWith } from './storyGround'

export const KEY = '4242:3'
export const SPOT = 30 * MAP.cols + 60
export const PEOPLE = peopleWith([farming(SPOT, { size: 0.01 })])
/* A people who keep away from strangers. */
export const SHY = { ...PEOPLE, lean: -0.7 }

/* A small village on a green world. */
export const HOME = bakeGround({ prep: { ...greenPrep, planet: samplePlanet('temperate', 4242) }, cell: SPOT, find: false, people: PEOPLE, light: { x: 0.9, y: 0.4 }, time: 100, turn: 0 })
export const FIRE = HOME.hamlets[0].hearth
const AWAY = { col: FIRE.col, row: FIRE.row + 900 }

/* Those who live there, and the time that goes by for them. */
export function living(book: Giftbook, people = PEOPLE) {
  const here = new Here()
  here.ground = HOME
  const folk = new Folk(here, new Tracks(), book)
  folk.arrive(HOME, people)
  const go = (seconds: number, given: Partial<Guests>, until: () => boolean = () => false): void => {
    for (let t = 0; t < seconds && !until(); t += 0.05) {
      folk.step(0.05, guestsOf(AWAY, given))
    }
  }
  return { here, folk, go }
}

export const thing = (kind: Thing['kind'], off = 30): Thing => ({ kind, shape: 0, id: -1, col: FIRE.col + off, row: FIRE.row + 40, air: null, laid: true, given: true })
export const pilot = { col: FIRE.col + 4, row: FIRE.row + 60 * FORE }
