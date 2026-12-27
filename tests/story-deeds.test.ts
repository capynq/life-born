import { describe, expect, test } from 'bun:test'
import { Deeds, type Deed } from '../src/story/deeds/deeds'
import { DEEDS } from '../src/story/deeds/deeds.constants'
import { Answerers } from '../src/story/force/answerers'
import type { Force } from '../src/story/force/force'
import { BLOWS, HURT } from '../src/story/force/force.constants'
import { Use, type Press } from '../src/story/force/use'
import { Gear } from '../src/story/gear/gear'
import { PIECES } from '../src/story/gear/pieces.constants'
import { seenAt } from '../src/story/hands/bench'
import type { GroundKey } from '../src/story/hands/finds'
import { bakeGround } from '../src/story/land/ground/bakeGround'
import { Here } from '../src/story/land/here'
import { MAP } from '../src/story/land/spot'
import { Tracks } from '../src/story/land/view/tracks'
import { FolkAnswers } from '../src/story/village/meet/answers'
import { Folk } from '../src/story/village/folk/folk'
import { WHO } from '../src/story/village/meet/meet.constants'
import { farming, greenPrep, landing, peopleWith, quietNews, withWorker } from './helpers/storyGround'

const ground: GroundKey = { sysId: 5, slot: 2, moon: -1, spot: 9 }
const deed = (over: Partial<Deed> = {}): Deed => ({ ground, col: 100, row: 50, what: 'hurt', by: 'pilot', year: 10, size: 3, ...over })

describe('what was done', () => {
  test('is found again by ground and cell', () => {
    const deeds = new Deeds()
    expect(deeds.state).toBeUndefined()
    deeds.add(deed({ col: 100.4 }))
    expect(deeds.at(ground, { col: 110, row: 50 }, 12).map((k) => k.col)).toEqual([100])
    expect(deeds.at(ground, { col: 130, row: 50 }, 12)).toEqual([])
    expect(deeds.at({ ...ground, spot: 10 }, { col: 100, row: 50 }, 12)).toEqual([])
    expect(deeds.at({ ...ground, moon: 0 }, { col: 100, row: 50 }, 12)).toEqual([])
    const again = new Deeds()
    again.restore(structuredClone(deeds.state))
    expect(again.state).toEqual(deeds.state as Deed[])
    again.restore(undefined)
    expect(again.state).toBeUndefined()
  })

  test('is kept up to a count: the smallest and oldest go first', () => {
    const deeds = new Deeds()
    for (let k = 0; k < DEEDS.most; k++) {
      deeds.add(deed({ year: 100 + k, size: k === 5 || k === 9 ? 1 : 3 }))
    }
    const years = (): number[] => (deeds.state ?? []).map((k) => k.year)
    deeds.add(deed({ year: 500 }))
    expect([years().length, years().includes(105), years().includes(109)]).toEqual([DEEDS.most, false, true])
    deeds.add(deed({ year: 501 }))
    expect(years().includes(109)).toBe(false)
    deeds.add(deed({ year: 502 }))
    expect([years().includes(100), years().includes(101)]).toEqual([false, true])
  })
})

const SPOT = 30 * MAP.cols + 60
const lives = (cell: number) => quietNews({ people: peopleWith([farming(cell)]), peopled: true, lived: true })

/* The people of a ground as they stand a while after she came. */
function village() {
  const people = peopleWith([farming(SPOT)])
  const here = new Here()
  here.ground = bakeGround({ prep: greenPrep, cell: SPOT, find: false, people, light: { x: 0.9, y: 0.4 }, time: 100, turn: 0 })
  const folk = new Folk(here, new Tracks())
  folk.arrive(here.ground, people)
  const who = folk.all.find((k) => !k.hidden)!
  const wronged: string[] = []
  const answers = new FolkAnswers(here, folk, (k, by, careless) => wronged.push(`${k.id} ${by}${careless ? ' careless' : ''}`))
  const aim = (force: Force) => answers.aim(force, who.col, seenAt(here, who) - WHO.up)
  return { here, who, wronged, answers, aim }
}

describe('harm to one who lives here', () => {
  test('the torch spares him; what does answer him waits for its wind-up, and it is noted once', () => {
    const { here, who, wronged, answers, aim } = village()
    const all = new Answerers()
    all.add(answers)
    expect(new Gear().pick((force, spare) => all.aim(force, who.col, seenAt(here, who) - WHO.up, spare))).toBeNull()
    const gear = new Gear({ ...PIECES, bar: { forces: ['push'], reach: 4, strength: 60 } })
    gear.wear('bar', 'belt1')
    gear.choose(0)
    const pick = () => gear.pick((force, spare) => all.aim(force, who.col, seenAt(here, who) - WHO.up, spare))
    expect(pick()).toBeNull()
    gear.choose(1)
    const got = pick()!
    expect(got.target).toMatchObject({ at: who, harms: true })
    const use = new Use(() => undefined)
    const press: Press = { x: 0, y: 0, held: true, key: false, wx: 0, wy: 0 }
    const go = (s: number, held = true): void => {
      for (let k = 0; k < Math.round(s * 20); k++) {
        use.step(0.05, { ...press, held })
      }
    }
    const begin = (): void => use.begin(got.target, { force: 'push', reach: 4, strength: 60, by: 'pilot' }, { col: who.col - 9, row: who.row }, { x: 0, y: 0 })
    begin()
    go(BLOWS.windup - 0.1)
    go(0.1, false)
    expect([who.hurt, wronged]).toEqual([undefined, []])
    begin()
    go(BLOWS.windup + 0.5)
    expect(who.hurt).toMatchObject({ down: HURT.down, by: 'pilot' })
    expect(wronged).toEqual([`${who.id} pilot`])
    answers.rest(HURT.down + HURT.heals)
    expect(who.hurt).toBeUndefined()
    who.hidden = true
    expect(aim('push')).toBeNull()
  })

  test('a chain reaches him: his own stays his, and his hand after it is noted as more', () => {
    const { who, wronged, answers } = village()
    const all = new Answerers()
    all.add(answers)
    const blow = { force: 'heat', at: { col: who.col, row: who.row }, dir: { x: 0, y: 0 }, reach: 2, strength: 1 } as const
    const sent = (by: 'pilot' | 'world'): void => {
      all.send({ ...blow, by })
      all.step(0.1)
    }
    const struck = (): void => {
      for (const t of answers.around('heat', who, 1)) {
        t.hit({ ...blow, by: 'pilot' }, 0.1)
      }
    }
    const own = (): string[] => wronged.filter((k) => k.startsWith(`${who.id} `))
    sent('pilot')
    sent('pilot')
    expect([who.hurt?.by, who.hurt?.meant]).toEqual(['pilot', undefined])
    expect(own()).toEqual([`${who.id} pilot careless`])
    struck()
    struck()
    sent('pilot')
    expect(own()).toEqual([`${who.id} pilot careless`, `${who.id} pilot`])
    expect(who.hurt?.meant).toBe(true)
  })

  test('what the world did is not his until he adds to it', () => {
    const { who, wronged, answers } = village()
    const all = new Answerers()
    all.add(answers)
    const blow = { force: 'push', at: { col: who.col, row: who.row }, dir: { x: 0, y: 0 }, reach: 2, strength: 1 } as const
    for (const by of ['world', 'world', 'pilot'] as const) {
      all.send({ ...blow, by })
      all.step(0.1)
    }
    expect(wronged.filter((k) => k.startsWith(`${who.id} `))).toEqual([`${who.id} world`, `${who.id} pilot careless`])
  })

  test('is remembered by his village’s fire on that ground', () => {
    withWorker((worker) => {
      const { scene, says, go } = landing(worker)
      go(40, () => scene.phase === 'foot')
      const spot = scene.here.ground!.spot
      says.news = lives(spot)
      go(12, () => scene.afoot.pilot.goal === null && scene.phase === 'foot')
      scene.afoot.send(null)
      go(20, () => scene.phase === 'aboard')
      go(4)
      const out = () => scene.villages.folk.all.find((k) => !k.hidden)
      go(30, () => out() !== undefined)
      const who = out()!
      scene.works.hands.answerers.send({ force: 'push', at: { col: who.col, row: who.row }, dir: { x: 0, y: 0 }, reach: 0.5, strength: 1, by: 'world' })
      go(0.2)
      expect(who.hurt).toBeDefined()
      const noted = scene.deeds.at(scene.works.bench.yard.key!, who.home.hamlet.hearth, 2)
      expect(noted.length).toBeGreaterThan(0)
      expect(noted[0]).toMatchObject({ what: 'hurt', by: 'world', year: 100, size: DEEDS.hurt })
      scene.works.hands.answerers.send({ force: 'push', at: { col: who.col, row: who.row }, dir: { x: 0, y: 0 }, reach: 0.5, strength: 1, by: 'pilot' })
      go(0.2)
      expect(scene.deeds.at(scene.works.bench.yard.key!, who.home.hamlet.hearth, 2).at(-1)).toMatchObject({ by: 'pilot', size: DEEDS.careless })
    })
  })
})
