import { describe, expect, test } from 'bun:test'
import { COMES, HITS, TURNED } from '../src/story/danger/danger.constants'
import { REGARD } from '../src/story/danger/fear/fear.constants'
import type { Rock } from '../src/story/danger/rock'
import { HELD_S } from '../src/story/base/press.constants'
import { BLOWS } from '../src/story/force/force.constants'
import { Hints } from '../src/story/hints/hints'
import { Lore } from '../src/story/lore/lore'
import { Deeds } from '../src/story/deeds/deeds'
import { BURNS, RAIN, REBUILT } from '../src/story/fire/fire.constants'
import { GLOVE, GLOVE_PLACE } from '../src/story/glove/glove.constants'
import { ROW } from '../src/story/gear/pieces.constants'
import { seenAt } from '../src/story/hands/bench'
import { GroundCues } from '../src/story/hints/groundCues'
import { keyWay } from '../src/story/hints/manner'
import { LINE } from '../src/story/line/line.constants'
import { inHut } from '../src/story/village/homes'
import { HAND } from '../src/story/village/roles/roles.constants'
import { offeredTo, takerOf } from '../src/story/village/meet/offer'
import { apart } from '../src/story/village/lay/lie'
import type { Hut } from '../src/story/village/village'
import { farming, landing, peopleWith, quietNews, withWorker } from './helpers/storyGround'

type Landing = ReturnType<typeof landing>

const keys = ({ input }: Landing): Set<string> => (input as unknown as { keys: Set<string> }).keys
const scarsOf = ({ scene }: Landing): number => (scene.danger.scars as unknown as { list: unknown[] }).list.length

/* He stands by a village, the glove on. */
function byVillage(what: (l: Landing) => void, worn = true): void {
  withWorker((worker) => {
    const l = landing(worker)
    const { scene, says, go } = l
    go(40, () => scene.phase === 'foot')
    const { spot } = scene.here.ground!
    says.news = quietNews({ people: peopleWith([farming(spot)]), peopled: true, lived: true })
    scene.afoot.send(null)
    go(20, () => scene.phase === 'aboard')
    go(4)
    go(60, () => scene.here.ground!.hamlets.length > 0 && scene.villages.folk.all.length > 0)
    /* Out again beside her, by E. */
    ;(l.input as unknown as { fresh: Set<string> }).fresh.add('KeyE')
    go(8, () => scene.phase === 'foot')
    go(1)
    expect([scene.phase, scene.here.ground!.hamlets.length > 0]).toEqual(['foot', true])
    const { bench, hands } = scene.works
    bench.gear = hands.gear
    if (worn) {
      hands.gear.wear(GLOVE, GLOVE_PLACE)
    }
    what(l)
  })
}

/* The pointer goes down on a cell of the picture and stays. */
function hold({ scene, input }: Landing, x: number, y: number): void {
  Object.assign(input, { mx: scene.here.x(x), my: scene.here.flat(y), clicked: true, held: true })
}

const lets = ({ input }: Landing): void => void Object.assign(input, { held: false })

/* One falls on a house, `off` cells from which he stands; on to when it has so many seconds left. */
function rockOver(l: Landing, left: number, off = 45) {
  const { scene, go } = l
  const { pilot } = scene.afoot
  const home = scene.here.ground!.hamlets[0]
  Object.assign(pilot, { col: home.hearth.col + 6, row: home.hearth.row + 14, goal: null })
  scene.danger.call()
  const rock = scene.danger.rock!
  const spot = { ...rock.to }
  Object.assign(pilot, { col: spot.col - off, row: spot.row })
  go(COMES.s + 1, () => rock.left < left)
  Object.assign(pilot, { col: spot.col - off, row: spot.row, goal: null })
  return { home, rock, spot }
}

/* A press on it as it is seen now, held until it has struck. */
function push(l: Landing, rock: Rock): void {
  const n = rock.pushed
  const { x, y } = rock.seen
  hold(l, x, y)
  l.go(1.6, () => rock.pushed > n)
  lets(l)
}

const lost = ({ scene }: Landing): number => scene.danger.fire.lost.size
const huts = ({ scene }: Landing): readonly Hut[] => scene.here.ground!.hamlets[0].huts

describe('the push glove', () => {
  test('at the right moment it flings the rock far off in a high arc, clear of all houses, and the village is saved', () => {
    byVillage((l) => {
      const { scene, go } = l
      const { rock, spot, home } = rockOver(l, 1.25)
      push(l, rock)
      expect([rock.pushed, rock.flung, rock.by]).toEqual([1, true, 'pilot'])
      expect(apart(rock.to, spot)).toBeGreaterThan(120)
      expect(rock.to.col).toBeGreaterThan(spot.col)
      const from = rock.z
      go(1)
      expect(rock.z).toBeGreaterThan(from + 60)
      go(8, () => scene.danger.rock === null)
      expect([scene.danger.rock, scene.danger.fire.burning.length]).toEqual([null, 0])
      expect(home.huts.every((k) => apart(k, rock.to) > k.r)).toBe(true)
      expect(scene.deeds.state?.some((k) => k.what === 'saved' && k.by === 'pilot')).toBe(true)
    })
  })

  test('folk who are in a house wall when the light appears step out of it before they stand and look up', () => {
    byVillage((l) => {
      const { scene, go } = l
      const folk = scene.villages.folk.all.slice(0, 7)
      const within = (): number => folk.filter((who) => huts(l).some((h) => inHut(h, who))).length
      folk.forEach((who, n) => {
        const h = huts(l)[n % huts(l).length]
        who.hidden = false
        who.put({ col: h.col + h.ux * h.hw * 0.8, row: h.row + h.uy * h.hw * 0.6 })
      })
      expect(within()).toBe(7)
      scene.danger.call()
      go(2)
      expect(within()).toBe(0)
    })
  })

  test('a push still on its way when it comes down does nothing to it any more', () => {
    byVillage((l) => {
      const { rock } = rockOver(l, 0.6, 70)
      const { danger, works } = l.scene
      const target = works.hands.answerers.aim('push', rock.seen.x, rock.seen.y, false, works.hands.gear.table.glove.reach)!
      const blow = { force: 'push' as const, at: rock.to, dir: { x: 1, y: 0 }, reach: 200, strength: 90, by: 'pilot' as const }
      l.go(3, () => danger.rock === null)
      expect(danger.rock).toBeNull()
      const { shake } = danger
      target.hit(blow, 0)
      expect([rock.pushed, rock.flung, danger.shake]).toEqual([0, false, shake])
    })
  })

  test('the view leans to it only while he is out on foot', () => {
    byVillage((l) => {
      rockOver(l, 3)
      const { scene, go } = l
      const leans = () => (scene.danger as unknown as { leans: unknown }).leans
      expect(leans()).not.toBeNull()
      scene.afoot.send(null)
      go(0.05)
      Object.assign(scene, { phase: 'aboard' })
      go(0.05)
      expect(scene.danger.rock).not.toBeNull()
      expect(leans()).toBeNull()
    })
  })

  test('too early it is only turned, and a second push may still fling it', () => {
    byVillage((l) => {
      const { rock, spot } = rockOver(l, 3.6)
      push(l, rock)
      expect([rock.pushed, rock.flung]).toEqual([1, false])
      const off = apart(rock.to, spot)
      expect(off).toBeGreaterThan(20)
      expect(off).toBeLessThanOrEqual(TURNED.far + 1)
      l.go(5, () => rock.left < 1.25)
      Object.assign(l.scene.afoot.pilot, { col: rock.to.col - 45, row: rock.to.row, goal: null })
      push(l, rock)
      expect([rock.pushed, rock.flung]).toEqual([2, true])
    })
  })

  test('from the other end of the village, and without the glove, nothing is pushed', () => {
    for (const worn of [false, true]) {
      byVillage((l) => {
        const { rock } = rockOver(l, 1.25, worn ? HITS.near + 30 : 45)
        hold(l, rock.seen.x, rock.seen.y)
        l.go(0.1)
        lets(l)
        l.go(0.9)
        expect([rock.pushed, l.scene.works.hands.palm.waves.length]).toEqual([0, 0])
      }, worn)
    }
  })

  test('a short press still takes the iron; a longer one throws it from him', () => {
    byVillage((l) => {
      const { scene, go } = l
      const { hands, bench } = scene.works
      const { pilot } = bench
      const put = () => {
        hands.loose.toss({ kind: 'iron', seed: 5, id: 77 } as never, { col: pilot.col + 22, row: pilot.row }, { z: 0, vc: 0, vr: 0, vz: 0 }, { laid: true })
        go(0.4)
        return bench.yard.things.find((k) => k.id === 77)!
      }
      const k = put()
      hold(l, k.col, seenAt(scene.here, k) - 3)
      go(HELD_S / 2)
      lets(l)
      go(3, () => hands.held.item !== null)
      expect(hands.held.item?.id).toBe(77)
      hands.lay()
      go(1.5)
      const again = bench.yard.things.find((q) => q.id === 77)!
      const was = again.col
      pilot.goal = null
      const side = Math.sign(was - pilot.col) || 1
      hold(l, again.col, seenAt(scene.here, again) - 3)
      go(1)
      lets(l)
      go(1)
      expect(hands.held.item).toBeNull()
      expect((again.col - was) * side).toBeGreaterThan(15)
    })
  })

  test('nobody is aimed at until it is taken in hand by its number', () => {
    byVillage((l) => {
      const { scene, go } = l
      const { hands, bench } = scene.works
      go(10, () => scene.villages.folk.all.some((k) => !k.hidden))
      const who = scene.villages.folk.all.find((k) => !k.hidden)!
      const at = () => hands.pickAt(who.col, seenAt(scene.here, who) - 8)
      bench.gear!.choose(0)
      expect(at()).toBeNull()
      bench.gear!.choose(1)
      expect(at()?.target.harms).toBe(true)
    })
  })
})

describe('the fire', () => {
  test('goes to neighbours, a few of them, and never through a village', () => {
    byVillage((l) => {
      const { scene, go } = l
      const { fire } = scene.danger
      const home = scene.here.ground!.hamlets[0]
      Object.assign(scene.afoot.pilot, { col: home.hearth.col, row: home.hearth.row + 30 })
      const n = huts(l).length
      expect(fire.light(huts(l)[0], home, 'pilot')).toBe(true)
      go(BURNS.s * (BLOWS.hops + 1))
      expect(fire.burning).toEqual([])
      expect(lost(l)).toBeGreaterThan(0)
      expect(lost(l)).toBeLessThan(n)
      expect(lost(l)).toBeLessThanOrEqual(Math.max(2, Math.floor(n / 2)))
      expect(fire.blazes.every(({ lit }) => lit.by === 'pilot' && (lit.hop ?? 0) < BLOWS.hops)).toBe(true)
      /* A house lit by another burns with less. */
      const next = fire.blazes.filter(({ lit }) => lit.hop !== undefined)
      expect(next.every(({ lit }) => Math.abs(lit.strength - BURNS.heat * BLOWS.fades ** lit.hop!) < 1e-9)).toBe(true)
    })
  })

  test('is put out where water bursts, and the house still stands', () => {
    byVillage((l) => {
      const { scene, go } = l
      const { fire } = scene.danger
      const [hut] = huts(l)
      const near = { force: 'water', dir: { x: 0, y: 0 }, strength: 1, by: 'pilot' } as const
      fire.light(hut, scene.here.ground!.hamlets[0], 'world')
      go(4)
      scene.works.hands.answerers.send({ ...near, at: { col: hut.col + 200, row: hut.row }, reach: 12 })
      go(0.2)
      expect(fire.burning.length).toBeGreaterThan(0)
      scene.works.hands.answerers.send({ ...near, at: { col: hut.col, row: hut.row }, reach: 12 })
      go(0.2)
      expect(fire.burns(hut)).toBeUndefined()
      expect(fire.lost.has(hut)).toBe(false)
    })
  })
})

describe('those who live there', () => {
  test('all come out and run from the spot, children before the grown, and some stumble', () => {
    byVillage((l) => {
      const { scene, go } = l
      const { rock, spot } = rockOver(l, COMES.s - 0.1, 150)
      const folk = scene.villages.folk.all
      const first = new Map<number, number>()
      let fallen = 0
      const was = new Map(folk.map((k) => [k.id, apart(k, spot)]))
      go(COMES.s, () => {
        for (const k of folk) {
          fallen += k.down ? 1 : 0
          if (!first.has(k.id) && k.gait > 0 && !k.hidden && apart(k, spot) > (was.get(k.id) ?? 0) + 8 && rock.age > 2) {
            first.set(k.id, rock.age)
          }
        }
        return rock.left < 0.5
      })
      expect(folk.every((k) => !k.hidden)).toBe(true)
      expect(folk.filter((k) => apart(k, spot) < 60)).toEqual([])
      expect(fallen).toBeGreaterThan(0)
      const mean = (child: boolean) => {
        const all = folk.filter((k) => k.looks.child === child).flatMap((k) => first.get(k.id) ?? [])
        return all.reduce((sum, k) => sum + k, 0) / (all.length || 1)
      }
      expect(mean(true)).toBeLessThan(mean(false))
    })
  })

  test('with a ball of water in his hands a press on the burning house takes him there and puts it out', () => {
    byVillage((l) => {
      const { scene, go } = l
      const { fire } = scene.danger
      const [hut] = huts(l)
      const { pilot } = scene.afoot
      fire.light(hut, scene.here.ground!.hamlets[0], 'world')
      go(2)
      Object.assign(pilot, { col: hut.out.col, row: hut.out.row + 90, goal: null })
      scene.works.hands.held.raise({ kind: 'water', shape: 0, id: -1 }, pilot.col, seenAt(scene.here, pilot))
      go(0.5)
      hold(l, hut.col, hut.row - hut.floor - 14)
      go(0.1)
      lets(l)
      go(8, () => fire.burns(hut) === undefined)
      expect([fire.burns(hut), fire.lost.has(hut), scene.works.hands.held.item]).toEqual([undefined, false, null])
    })
  })

  test('one who walks on is still within reach of the glove, and of no other hand', () => {
    byVillage((l) => {
      const { scene, go } = l
      go(10, () => scene.villages.folk.all.some((k) => !k.hidden))
      const who = scene.villages.folk.all.find((k) => !k.hidden)!
      const { answerers, gear } = scene.works.hands
      const y = scene.here.height(who.col, who.row)
      const at = (reach: number) => answerers.aim('push', who.col, who.row - y - 6, false, reach)
      const off = { col: who.col + 60, row: who.row }
      expect(at(gear.table.glove.reach)?.near(off)).toBe(true)
      expect(at(0)?.near(off)).toBe(false)
    })
  })

  test('one who was thrown down lies there until he has got over it', () => {
    byVillage((l) => {
      const { scene, go } = l
      go(10, () => scene.villages.folk.all.some((k) => !k.hidden))
      const who = scene.villages.folk.all.find((k) => !k.hidden)!
      scene.works.hands.answerers.send({ force: 'push', at: { col: who.col, row: who.row }, dir: { x: 0, y: 0 }, reach: 2, strength: 90, by: 'pilot' })
      go(0.2)
      expect(who.fallen).toBeGreaterThan(0)
      go(5)
      expect(who.fallen).toBe(0)
    })
  })

  test('one who lies is offered nothing until he is up again', () => {
    byVillage((l) => {
      const { scene, go } = l
      const { folk } = scene.villages
      go(10, () => folk.all.some((k) => !k.hidden && !k.looks.child))
      const who = folk.all.find((k) => !k.hidden && !k.looks.child)!
      const table = { laid: [], take: () => ({ kind: 'iron' as const, shape: 0, id: -1 }), give: () => {}, forget: () => {} }
      const come = (aims: typeof who | null) => ({ pilot: { col: who.col + 6, row: who.row }, bears: { kind: 'iron' as const, shape: 0, id: -1 }, aims, table, ship: scene.ship })
      expect(offeredTo(folk.places, come(who), null)).toBe(who)
      scene.works.hands.answerers.send({ force: 'push', at: { col: who.col, row: who.row }, dir: { x: 0, y: 0 }, reach: 2, strength: 90, by: 'pilot' })
      go(0.2)
      expect(who.fallen).toBeGreaterThan(0)
      expect(offeredTo(folk.places, come(who), null)).toBeNull()
      expect(offeredTo(folk.places, come(null), who)).not.toBe(who)
      const makes = [{ ...folk.places[0]!, folk: [who], giving: { makes: () => 'smith' } }] as unknown as typeof folk.places
      expect(takerOf(makes, { kind: 'iron' }, who, 40)).toBeNull()
      go(5, () => who.fallen === 0)
      expect(offeredTo(folk.places, come(who), null)).toBe(who)
      expect(takerOf(makes, { kind: 'iron' }, who, 40)?.at).toBe(who)
    })
  })

  test('when the one he brings a thing to is knocked over, he waits before him, the thing in his arms, until he is up', () => {
    for (const leaves of [false, true]) {
      byVillage((l) => {
        const { scene, go } = l
        const { folk } = scene.villages
        const { hands } = scene.works
        const { pilot } = scene.afoot
        go(10, () => folk.all.some((k) => !k.hidden && !k.looks.child))
        const who = folk.all.find((k) => !k.hidden && !k.looks.child)!
        Object.assign(pilot, { col: who.col + HAND.reach + 14, row: who.row, goal: null })
        const lain = (): number => scene.works.bench.yard.things.filter((k) => k.kind === 'iron').length
        const before = lain()
        hands.held.item = { kind: 'iron', shape: 0, id: -1 }
        hands.errand = { what: 'give', to: { at: who, near: HAND.reach }, sent: null }
        hands.answerers.send({ force: 'push', at: { col: who.col, row: who.row }, dir: { x: 0, y: 0 }, reach: 2, strength: 90, by: 'pilot' })
        go(0.2)
        expect(who.fallen).toBeGreaterThan(0)
        go(3, () => apart(who, pilot) < HAND.reach)
        go(0.2)
        expect([who.fallen > 0, apart(who, pilot) < HAND.reach + 1, hands.held.item?.kind, hands.errand?.what]).toEqual([true, true, 'iron', 'give'])
        if (leaves) {
          keys(l).add('KeyS')
          go(0.3)
          keys(l).clear()
          go(3)
          expect([hands.errand === null, hands.held.item?.kind]).toEqual([true, 'iron'])
          return
        }
        go(4, () => hands.held.item === null)
        expect([who.fallen, hands.held.item === null, hands.errand === null]).toEqual([0, true, true])
        go(1)
        expect(lain()).toBe(before)
      })
    }
  })

  test('in rain a fire goes out by itself, but not where a world is dry', () => {
    for (const dry of [false, true]) {
      byVillage((l) => {
        const { scene, says, go } = l
        const { fire, rain } = scene.danger
        const g = scene.here.ground!
        const [home] = g.hamlets
        Object.assign(g, { dry })
        Object.assign(home, { water: null })
        /* A year in which one comes. */
        const { year } = says.news
        let after = 0
        for (let k = 0; k < 12 && after === 0; k++) {
          says.news = { ...says.news, year: year + k }
          go(0.1)
          fire.light(home.huts[0], home, 'world')
          go(RAIN.after + 2, () => rain.share > 0)
          after = rain.share > 0 ? fire.burning.length : 0
          if (after === 0) {
            fire.leave()
          }
        }
        expect(after > 0).toBe(!dry)
        if (!dry) {
          go(RAIN.s)
          expect(fire.burning).toEqual([])
          go(1)
          expect(rain.share).toBe(0)
        }
      })
    }
  })
})

describe('what the rock leaves', () => {
  test('unpushed it burns a house and is no deed of his; the rest of the village stands', () => {
    byVillage((l) => {
      const { scene, go } = l
      const { home } = rockOver(l, 0.2)
      go(3, () => scene.danger.rock === null)
      expect(scene.danger.fire.burning.map((k) => k.lit.by)).toEqual(['world'])
      go(BURNS.s * 4)
      expect(lost(l)).toBeLessThan(home.huts.length)
      expect(scene.villages.folk.all.length).toBeGreaterThan(0)
      const burnt = (scene.deeds.state ?? []).filter((k) => k.what === 'burnt')
      expect(burnt.length).toBe(lost(l))
      expect(burnt.every((k) => k.by === 'world')).toBe(true)
    })
  })

  test('scar and lost house outlast a reload, and folk build the house up again in time, not the scar', () => {
    byVillage((l) => {
      const { scene, says } = l
      const { fire } = scene.danger
      const key = scene.works.bench.yard.key!
      const [hut] = huts(l)
      const { year } = says.news
      scene.deeds.add({ ground: key, col: hut.col, row: hut.row, what: 'burnt', by: 'world', year, size: 3 })
      scene.deeds.add({ ground: key, col: hut.col + 60, row: hut.row + 20, what: 'scar', by: 'pilot', year, size: 2 })
      const kept = new Deeds()
      kept.restore(JSON.parse(JSON.stringify(scene.deeds.state)))
      scene.deeds.restore(kept.state)
      scene.danger.arrive()
      expect([fire.lost.has(hut), scarsOf(l)]).toEqual([true, 1])
      says.news = { ...says.news, year: year + REBUILT + 1 }
      l.go(0.1)
      scene.danger.rebuilt()
      expect([fire.lost.has(hut), scarsOf(l)]).toEqual([false, 1])
    })
  })

  test('none comes at a first visit', () => {
    byVillage((l) => {
      const { scene, go } = l
      const { hearth } = scene.here.ground!.hamlets[0]
      Object.assign(scene.afoot.pilot, { col: hearth.col, row: hearth.row + 20 })
      go(120, () => scene.danger.rock !== null)
      expect(scene.danger.rock).toBeNull()
      expect(scene.deeds.state?.some((k) => k.what === 'met')).toBe(true)
    })
  })
})

describe('the hint beside the rock', () => {
  const shown = (l: Landing): string[] => {
    const lore = new Lore()
    const hints = new Hints(lore, { mouse: true })
    const cues = new GroundCues(l.scene, l.input, hints.did)
    const { rock } = rockOver(l, 3.6)
    const out = new Set<string>()
    l.go(3, () => {
      cues.step(1 / 30)
      hints.step(1 / 30, { place: 'foot', cues: () => cues.cues() })
      if (hints.cue !== null) {
        out.add(`${hints.cue.act} ${rock.left < 1.7 ? 'late' : 'soon'}`)
      }
      return false
    })
    return [...out]
  }

  test('comes at once, whatever else there is, and nothing else is hinted at', () => {
    byVillage((l) => expect(shown(l)).toEqual(['fling soon', 'fling late']))
  })

  test('is danger: its picture stands in its first moment, in a place he has only come to', () => {
    byVillage((l) => {
      const hints = new Hints(new Lore(), { mouse: false })
      const cues = new GroundCues(l.scene, l.input, hints.did)
      rockOver(l, 3.6)
      l.go(1, () => cues.cues().length > 0)
      expect(cues.cues().map((k) => [k.act, k.need])).toEqual([['fling', 'now']])
      hints.step(1 / 30, { place: 'foot', cues: () => cues.cues(), talk: { busy: true, wants: true, tipped: () => undefined } })
      expect(hints.film?.act).toBe('fling')
    })
  })

  test.each(['torch', GLOVE, LINE])('names the key that flings it, in his hand the %s', (tool) => {
    byVillage((l) => {
      const { gear, use } = l.scene.works.hands
      gear.wear(LINE, 'belt2')
      gear.choose(ROW.findIndex((place) => gear.at(place) === tool))
      const cues = new GroundCues(l.scene, l.input, () => undefined)
      const { rock } = rockOver(l, 3.6)
      l.go(1, () => cues.cues().length > 0)
      expect([gear.chosen, ...cues.cues().map((k) => keyWay(k).key)]).toEqual([tool, 'f'])
      keys(l).add('KeyF')
      ;(l.input as unknown as { fresh: Set<string> }).fresh.add('KeyF')
      l.go(1 / 60)
      expect(use.target?.at).toBe(rock.to)
    })
  })

  test('a village he came to unasked is a visit, once', () => {
    byVillage((l) => {
      const { acts, cues } = withWater(l, huts(l)[0])
      l.go(4, () => {
        cues.step(1 / 30)
        return false
      })
      expect(acts.filter((k) => k === 'visit')).toEqual(['visit'])
    })
  })

  /* He stands before a house, water in his arms; what was done is written down. */
  const withWater = ({ scene, input }: Landing, hut: Hut) => {
    const { pilot } = scene.afoot
    Object.assign(pilot, { col: hut.out.col, row: hut.out.row + 8, goal: null })
    scene.works.hands.held.raise({ kind: 'water', shape: 0, id: -1 }, pilot.col, seenAt(scene.here, pilot))
    const acts: string[] = []
    return { acts, cues: new GroundCues(scene, input, (act) => void acts.push(act)) }
  }

  test('of two fires it is about the one beside him', () => {
    byVillage((l) => {
      const { scene, go } = l
      const [a, ...more] = huts(l)
      const b = more.sort((p, q) => apart(q, a) - apart(p, a))[0]
      const home = scene.here.ground!.hamlets[0]
      expect([a, b].map((k) => scene.danger.fire.light(k, home, 'world'))).toEqual([true, true])
      const { cues } = withWater(l, b)
      go(0.2)
      cues.step(1 / 30)
      expect(cues.cues().map((k) => [k.act, Math.round(k.x - scene.here.x(b.col))])).toEqual([['douse', 0]])
    })
  })

  test('water on a fire is no gift to the one who stands near', () => {
    byVillage((l) => {
      const { scene, go } = l
      const [hut] = huts(l)
      scene.danger.fire.light(hut, scene.here.ground!.hamlets[0], 'world')
      const { acts, cues } = withWater(l, hut)
      go(0.2)
      cues.step(1 / 30)
      const who = scene.villages.folk.all.find((k) => !k.hidden)!
      Object.assign(who, { col: scene.afoot.pilot.col + 20, row: scene.afoot.pilot.row })
      ;(l.input as unknown as { fresh: Set<string> }).fresh.add('KeyE')
      for (let i = 0; i < 90; i++) {
        go(1 / 30)
        cues.step(1 / 30)
      }
      expect(acts).toContain('douse')
      expect(acts).not.toContain('give')
    })
  })

  test('without the glove there is none', () => {
    byVillage((l) => expect(shown(l)).toEqual([]), false)
  })
})

describe('what a village keeps of him', () => {
  const deed = ({ scene, says }: Landing, what: 'saved' | 'hurt', over = {}) => scene.deeds.add({ ground: scene.works.bench.yard.key!, ...scene.here.ground!.hamlets[0].hearth, what, by: 'pilot', year: says.news.year, size: 3, ...over })
  const comes = ({ scene, go }: Landing): void => {
    const { hearth } = scene.here.ground!.hamlets[0]
    Object.assign(scene.afoot.pilot, { col: hearth.col + 30, row: hearth.row + 25, goal: null })
    go(1)
  }

  test('one he saved runs to him, also when he comes again after a sleep and a reload', () => {
    byVillage((l) => {
      const { scene, go } = l
      const { danger, deeds, villages: { folk } } = scene
      deed(l, 'saved')
      const kept = JSON.parse(JSON.stringify(deeds.state))
      deeds.restore([])
      comes(l)
      expect(danger.regard.glad).toBe(0)
      deeds.restore(kept)
      danger.rebuilt()
      comes(l)
      expect(danger.regard.glad).toBeGreaterThan(0)
      go(8)
      const about = folk.all.filter((k) => !k.hidden && apart(k, scene.afoot.pilot) < 45)
      expect(about.length).toBeGreaterThan(folk.all.length / 2)
      expect(about.some((k) => k.waves)).toBe(true)
      go(10)
      expect(danger.regard.glad).toBe(0)
      danger.rebuilt()
      comes(l)
      expect(danger.regard.glad).toBeGreaterThan(0)
    })
  })

  test('one he harmed shuts its doors for a while; carelessness and what the world did shut none', () => {
    byVillage((l) => {
      const { scene, go } = l
      const { danger, villages: { folk } } = scene
      deed(l, 'hurt', { size: 2 })
      deed(l, 'hurt', { by: 'world' })
      comes(l)
      expect(danger.regard.shut).toBe(0)
      deed(l, 'hurt')
      go(25)
      expect(folk.all.filter((k) => !k.hidden)).toEqual([])
      go(REGARD.shut + REGARD.more)
      expect(folk.all.some((k) => !k.hidden)).toBe(true)
    })
  })
})
