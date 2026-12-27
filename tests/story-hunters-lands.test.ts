import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { Evening } from '../src/story/evening/evening'
import type { Act } from '../src/story/hints/cue'
import { FILMS } from '../src/story/hints/film/films'
import { Hints } from '../src/story/hints/hints'
import { wayTo } from '../src/story/beasts/herd/beast'
import { turnTo } from '../src/story/base/math'
import { ASIDE } from '../src/story/hunters/hints/hints.constants'
import { DEN, PLUCK, PROWL, WATCH } from '../src/story/hunters/hunters.constants'
import { Prowl } from '../src/story/hunters/ways/prowl'
import { Stalk } from '../src/story/hunters/ways/stalk'
import { GLOVE, GLOVE_PLACE } from '../src/story/glove/glove.constants'
import { PIECES } from '../src/story/gear/pieces.constants'
import { FORE } from '../src/story/land/ground/ground.constants'
import type { LandScene } from '../src/story/land/landScene'
import { Lore } from '../src/story/lore/lore'
import { apart, offBy } from '../src/story/village/lay/lie'
import { landed } from './helpers/hintsRig'
import { withWorker } from './helpers/storyGround'
import { standInPage } from './helpers/storyRig'
import { standingHunters } from '../src/story/hunters/paint/view'
import { standsBy, type Landing } from './helpers/storyByVillage'
import { aboard, flies, inWorld, WAYS } from './helpers/storyLow'

/* Every ground here has hunters where it has a place for them, and evening comes soon. */
let leavePage: () => void
beforeAll(() => {
  Evening.soon = 2
  leavePage = standInPage()
})
afterAll(() => {
  Evening.soon = null
  leavePage()
})

const night = ({ hunters: { evening } }: LandScene): void => void Object.assign(evening, { hour: 'night', s: 2, lasts: 1e4, nights: 1 })
const byVillage = (what: (l: Landing) => void): void => standsBy(what, [GLOVE, GLOVE_PLACE])

describe('a village by night', () => {
  test('two watch with a brand by the fire, the others go in, and by day all come out again', () => {
    byVillage(({ scene, go }) => {
      const { hunters, villages: { folk } } = scene
      night(scene)
      go(40)
      expect(hunters.watch.brands.length).toBe(WATCH.many)
      expect(folk.all.filter((k) => !k.hidden && k.role === null)).toHaveLength(WATCH.many)
      Object.assign(hunters.evening, { hour: 'dawn', s: 0, lasts: 34 })
      go(80)
      expect(hunters.watch.brands).toEqual([])
      const out = new Set<number>()
      go(60, () => {
        folk.all.filter((k) => !k.hidden).forEach((k) => out.add(k.id))
        return false
      })
      expect(out.size).toBeGreaterThan(folk.all.length * 0.9)
    })
  }, 60_000)

  test('where no hunter has its den they watch all the same, and one sees their brands', () => {
    byVillage(({ scene, go }) => {
      const { hunters, here } = scene
      hunters.dens.pack = null
      Object.assign(hunters.evening, { hour: 'day', s: 0, lasts: 1 })
      go(3)
      expect(hunters.evening.hour).toBe('dusk')
      night(scene)
      go(20)
      expect(hunters.watch.brands).toHaveLength(WATCH.many)
      expect(standingHunters(null as never, here, hunters, [0, 0, 0]).length).toBeGreaterThan(0)
    })
  }, 60_000)

  test('they come round it and no nearer, those who watch go to meet them and drive them off', () => {
    byVillage(({ scene, go }) => {
      const { hunters, here } = scene
      const pack = hunters.pack!
      const [home] = here.ground!.hamlets
      night(scene)
      go(1)
      hunters.hunt = new Prowl(home, 1)
      Object.assign(pack, { mood: 'hunt', night: 1, pluck: PLUCK.all })
      pack.beasts.forEach((k, n) => Object.assign(k, offBy(home.hearth, -(home.reach + PROWL.out + 30), n * 10)))
      let [least, waved] = [Infinity, false]
      go(PROWL.most * 2, () => {
        least = Math.min(least, ...pack.beasts.map((k) => apart(k, home.hearth)))
        waved ||= hunters.watch.brands.some((k) => k.waves)
        return hunters.hunt === null
      })
      expect([hunters.hunt === null, waved, pack.mood]).toEqual([true, true, 'home'])
      expect(pack.pluck).toBeLessThan(PLUCK.all)
      expect(least).toBeGreaterThan(home.reach)
    })
  }, 60_000)

  test('where water closes the way round, they turn and go back the other way', () => {
    byVillage(({ scene, go }) => {
      const { hunters, here } = scene
      const pack = hunters.pack!
      const [home] = here.ground!.hamlets
      night(scene)
      go(1)
      hunters.watch.step = () => undefined
      hunters.hunt = new Prowl(home, 1)
      Object.assign(pack, { mood: 'hunt', night: 1, pluck: PLUCK.all })
      pack.beasts.forEach((k, n) => Object.assign(k, offBy(home.hearth, -(home.reach + PROWL.out), n * 6)))
      const [first] = pack.beasts
      const from = (at: { col: number; row: number }): number => turnTo(Math.PI, wayTo(home.hearth, at))
      const dry = here.wet.bind(here)
      here.wet = (col, row) => (Math.abs(from({ col, row })) > 0.7 ? 9 : dry(col, row))
      let [least, most] = [0, 0]
      go(50, () => {
        least = Math.min(least, from(first))
        most = Math.max(most, from(first))
        return false
      })
      expect(least).toBeLessThan(-0.35)
      expect(most).toBeGreaterThan(0.35)
    })
  }, 60_000)

  test('penned in on both sides they give it up and go home', () => {
    byVillage(({ scene, go }) => {
      const { hunters, here } = scene
      const pack = hunters.pack!
      const [home] = here.ground!.hamlets
      night(scene)
      go(1)
      hunters.watch.step = () => undefined
      hunters.hunt = new Prowl(home, 1)
      Object.assign(pack, { mood: 'hunt', night: 1, pluck: PLUCK.all })
      pack.beasts.forEach((k, n) => Object.assign(k, offBy(home.hearth, -(home.reach + PROWL.out), n * 6)))
      const [first] = pack.beasts
      const dry = here.wet.bind(here)
      const pen = { col: first.col, row: first.row }
      here.wet = (col, row) => (apart(pen, { col, row }) > 5 ? 9 : dry(col, row))
      go(PROWL.most / 2, () => hunters.hunt === null)
      expect([hunters.hunt === null, pack.mood, pack.pluck]).toEqual([true, 'home', PLUCK.all])
    })
  }, 60_000)

  test('whoever helps them against one has their thanks, once a night', () => {
    byVillage(({ scene, go }) => {
      const { hunters, here, deeds, works } = scene
      const pack = hunters.pack!
      night(scene)
      go(1)
      hunters.hunt = new Prowl(here.ground!.hamlets[0], 1)
      Object.assign(pack, { mood: 'hunt', night: 1, pluck: PLUCK.all })
      const saved = (): number => (deeds.state ?? []).filter((k) => k.what === 'saved').length
      const [who] = pack.beasts
      for (let n = 0; n < 2; n++) {
        works.hands.answerers.around('push', who, 1).forEach((k) => k.hit({ force: 'push', at: { col: who.col - 9, row: who.row }, dir: { x: 1, y: 0 }, reach: 40, strength: PIECES.glove.strength, by: 'pilot' }, 0.02))
        expect(saved()).toBe(1)
        who.led = null
        who.down = false
      }
    })
  }, 60_000)

  test('something worse: the doors open and nobody watches', () => {
    byVillage(({ scene, go }) => {
      const { hunters, danger, villages: { folk } } = scene
      night(scene)
      go(40)
      Object.defineProperty(danger, 'rock', { get: () => ({ col: 0, row: 0 }), configurable: true })
      const { watch } = hunters
      watch.step(folk.all, scene.works.homes, { dark: 1, prowls: [], alarm: true })
      expect([watch.brands.length, folk.all.filter((k) => k.hidden && k.todo.every((q) => q.does !== 'inside')).length]).toEqual([0, 0])
    })
  }, 60_000)
})

describe('she flies over the end of a ground', () => {
  test('those out there keep their place on the world, go home, and are by their den when she is back', () => {
    withWorker((worker) => {
      let met = 0
      for (const [code, back] of WAYS) {
        const made = aboard(worker)
        const { scene, go } = made
        const { hunters, beasts, here } = scene
        const { pack } = hunters
        expect(pack).not.toBeNull()
        const { spot } = here.ground!
        const den = inWorld(scene, pack!.den)
        night(scene)
        go(1)
        pack!.mood = 'hunt'
        pack!.beasts.forEach((k, n) => Object.assign(k, { col: scene.ship.col + n * 9, row: scene.ship.row + 20 }))
        let was = pack!.beasts.map((k) => inWorld(scene, k))
        flies(made, code, 1, (crossed) => {
          const now = pack!.beasts.map((k) => inWorld(scene, k))
          if (crossed) {
            met += pack!.beasts.every((k) => beasts.strays.includes(k)) ? 1 : 0
            now.forEach((k, n) => expect(Math.hypot(k.col - was[n].col, k.row - was[n].row)).toBeLessThan(4))
            expect([hunters.hunt, pack!.mood]).toEqual([null, 'home'])
          }
          was = now
        })
        flies(made, code, 1)
        flies(made, back, 2)
        expect(here.ground!.spot).toBe(spot)
        expect(hunters.pack).toBe(pack)
        const now = inWorld(scene, hunters.pack!.den)
        expect([Math.round(now.col), Math.round(now.row)]).toEqual([Math.round(den.col), Math.round(den.row)])
        expect(Math.max(...pack!.beasts.map((k) => apart(k, pack!.den)))).toBeLessThan(DEN.r * 4)
        expect(new Set(beasts.strays).size).toBe(beasts.strays.length)
      }
      expect(met).toBe(WAYS.length)
    })
  }, 120_000)

  test('whoever went in for the night comes out of his house again, whatever ground is under her then', () => {
    byVillage((l) => {
      const { scene, go } = l
      const { hunters, villages: { folk } } = scene
      night(scene)
      go(40)
      expect(folk.all.some((k) => k.hidden)).toBe(true)
      hunters.crossed(scene.here.ground!.spot + 1, { col: 0, row: 0 }, scene.ship)
      Object.assign(hunters.evening, { hour: 'dawn', s: 0, lasts: 34 })
      const out = new Set<number>()
      go(140, () => {
        folk.all.filter((k) => !k.hidden).forEach((k) => out.add(k.id))
        return false
      })
      expect(out.size).toBe(folk.all.length)
    })
  }, 60_000)
})

describe('what he is told', () => {
  const creeping = (deg: number) => {
    const r = landed()
    r.draw()
    const { hunters, afoot: { pilot }, ship } = r.scene
    const [who] = hunters.pack!.beasts
    Object.assign(ship, offBy(pilot, -400, 0))
    Object.assign(who, offBy(pilot, Math.cos(deg) * 40, Math.sin(deg) * 40))
    const stalk = new Stalk(1, () => undefined)
    stalk.creeps = who
    hunters.hunt = stalk
    return { ...r, who, stalk, pilot, hunters }
  }

  test('one comes on behind him: the key that takes him across its way, and nothing else', () => {
    for (const [deg, keys] of [[0, 'ws'], [Math.PI / 2, 'ad'], [Math.PI, 'ws'], [-Math.PI / 2, 'ad']] as const) {
      const { cues, who, pilot } = creeping(deg)
      const all = cues.cues()
      expect(all.map((k) => [k.act, k.need])).toEqual([['aside', 'now']])
      expect(keys).toContain(all[0].toward!)
      /* The picture is never on the side it comes from. */
      expect(all[0].hang !== undefined).toBe(deg === -Math.PI / 2)
      expect(Math.abs(turnTo(wayTo(who, pilot), deg + Math.PI))).toBeLessThan(0.01)
    }
    expect(FILMS.aside).toBeDefined()
  })

  test('by a wall he is sent the other way', () => {
    const open = creeping(0)
    expect(open.cues.cues()[0].toward).toBe('s')
    const { row } = open.pilot
    open.draw(undefined, (at) => at.row > row + 3)
    open.pilot.row = row
    open.hunters.hunt = open.stalk
    open.stalk.creeps = open.who
    expect(open.cues.cues()[0].toward).toBe('w')
  })

  test('he stepped aside often enough: only its key as it crouches, and then none', () => {
    const { cues, scene, stalk, who } = creeping(0)
    const { lore } = scene.ports.finds
    const times = (n: number): void => void Object.assign(lore, { times: () => n })
    times(ASIDE.learns)
    expect(cues.cues().some((k) => k.act === 'aside')).toBe(false)
    stalk.leap = { who, phase: 'winds', share: 0 } as never
    expect(cues.cues().map((k) => [k.act, k.still])).toEqual([['aside', true]])
    times(ASIDE.knows)
    expect(cues.cues().some((k) => k.act === 'aside')).toBe(false)
  })

  test('he stands by a stone and is told of it: one that comes breaks in at once, and once it is gone the stone is told again', () => {
    const { cues, stalk, who, pilot, lay } = creeping(0)
    const lore = new Lore()
    lore.did('go')
    lore.did('land')
    const hints = new Hints(lore, { mouse: false })
    const DT = 1 / 30
    const until = (act: Act, seconds: number): number => {
      let t = 0
      for (; t < seconds && hints.film?.act !== act; t += DT) {
        cues.step(DT)
        const all = cues.cues()
        hints.step(DT, { place: 'foot', cues: () => all, talk: { busy: false, wants: false, stands: { x: pilot.col, y: pilot.row / FORE }, tipped: () => undefined } })
      }
      return t
    }
    lay(offBy(pilot, 6, 0))
    stalk.creeps = null
    expect(until('take', 12)).toBeLessThan(12)
    stalk.creeps = who
    expect(until('aside', 3)).toBeLessThan(0.1)
    stalk.creeps = null
    expect(until('take', 12)).toBeLessThan(6)
  })
})
