import { expect, test } from 'bun:test'
import type { Load } from '../src/story/hands/things/load'
import { GroundCues } from '../src/story/hints/groundCues'
import { blow } from '../src/story/hurt/blow'
import { FIRE, MARK } from '../src/story/hurt/hurt.constants'
import { apart } from '../src/story/village/lay/lie'
import { standsBy, type Landing } from './helpers/storyByVillage'
import { landing, withWorker } from './helpers/storyGround'

const hurts = ({ scene }: Landing) => scene.ports.needs.hurts
const bears = ({ scene }: Landing, kind: Load): void => void Object.assign(scene.works.hands.held, { item: { kind, shape: 0, id: -1 } })
const presses = (l: Landing): void => {
  ;(l.input as unknown as { fresh: Set<string> }).fresh.add('KeyE')
  l.go(0.1)
}
/* So often that he has no place left. */
const beaten = (l: Landing): void => {
  for (let k = 0; k < 3; k++) {
    blow(l.scene.works.hands, 'leap', 0.7)
    hurts(l).step(MARK.apart + 0.1)
  }
}
/* He is put down on the ground, far from all that is his. */
const walks = ({ scene }: Landing, col: number): void => scene.afoot.pilot.put({ col: scene.ship.col + col, row: scene.ship.row + 40 }, null)

test('where someone lives he wakes by the fire, whole, one of them beside him, and what he bore lies where he fell', () => {
  standsBy((l) => {
    const { scene, go } = l
    const { afoot: { pilot }, works } = scene
    const [{ hearth }] = works.homes
    /* Away from her too: beside her it would go in at the hatch. */
    const side = Math.sign(hearth.col - scene.ship.col) || 1
    pilot.put({ col: hearth.col + side * 70, row: hearth.row + 20 }, null)
    expect(apart(pilot, scene.ship)).toBeGreaterThan(apart(pilot, hearth))
    const fell = { col: pilot.col, row: pilot.row }
    bears(l, 'gourd')
    go(1.5)
    beaten(l)
    let dark = 0
    go(8, () => {
      dark = Math.max(dark, scene.dark)
      return !hurts(l).any
    })
    expect(dark).toBeGreaterThan(0.9)
    expect(scene.phase).toBe('foot')
    expect(apart(pilot, hearth)).toBeLessThan(FIRE.near)
    go(0.3)
    expect(works.bench.yard.things.some((k) => k.kind === 'gourd' && apart(k, fell) < 55)).toBe(true)
    expect(scene.villages.folk.all.some((k) => apart(k, pilot) < 20)).toBe(true)
    go(3)
    expect([pilot.down, scene.dark, scene.ashore.falling.on]).toEqual([0, 0, false])
  }, null)
})

test('where no one lives he wakes aboard', () => {
  withWorker((worker) => {
    const l = landing(worker)
    l.go(40, () => l.scene.phase === 'foot')
    l.go(3)
    beaten(l)
    l.go(8, () => l.scene.phase !== 'foot')
    expect([l.scene.phase, hurts(l).any]).toEqual(['aboard', false])
  })
})

test('one who lives by a fire tends to him at E, and only by the fire', () => {
  standsBy((l) => {
    const { scene } = l
    const [{ hearth }] = scene.works.homes
    const { care } = scene.ashore
    hurts(l).struck('leap', 0.7)
    scene.afoot.pilot.put({ col: hearth.col + 3 * FIRE.near, row: hearth.row }, null)
    expect(care.nurse).toBeNull()
    scene.afoot.pilot.put({ col: hearth.col + FIRE.side, row: hearth.row + FIRE.below }, null)
    l.go(0.2)
    expect(care.nurse).not.toBeNull()
    const who = care.nurse!.who
    who.put({ col: hearth.col - 30, row: hearth.row })
    presses(l)
    expect([hurts(l).any, care.done]).toEqual([false, true])
    expect(care.nurse).toBeNull()
    l.go(2.5)
    expect(apart(who, scene.afoot.pilot)).toBeLessThan(20)
  }, null)
})

test('what he bears does it too, and is gone then; iron does not', () => {
  withWorker((worker) => {
    const l = landing(worker)
    l.go(40, () => l.scene.phase === 'foot')
    l.go(3)
    const { held } = l.scene.works.hands
    for (const [kind, heals] of [['iron', false], ['gourd', true], ['green', true]] as const) {
      walks(l, 60)
      hurts(l).mend()
      hurts(l).struck('leap', 0.7)
      bears(l, kind)
      l.go(0.1)
      expect(l.scene.ashore.care.cures).toBe(heals)
      if (heals) {
        presses(l)
        expect([hurts(l).any, held.item]).toEqual([false, null])
      }
      held.empty()
    }
  })
})

test('up her ladder he is whole again', () => {
  withWorker((worker) => {
    const l = landing(worker)
    l.go(40, () => l.scene.phase === 'foot')
    hurts(l).struck('bolt', 0.9)
    l.scene.afoot.send(null)
    l.go(20, () => l.scene.phase === 'aboard')
    expect([l.scene.phase, hurts(l).any]).toEqual(['aboard', false])
    expect(l.scene.ashore.care.done).toBe(false)
  })
})

test('a house that burns before him gets the water in his arms, however hurt he is', () => {
  standsBy((l) => {
    const { scene } = l
    const { afoot: { pilot }, works: { homes: [home], hands }, danger: { fire }, ashore: { care } } = scene
    hurts(l).struck('leap', 0.7)
    bears(l, 'green')
    pilot.put({ col: scene.ship.col + 90, row: scene.ship.row + 40 }, null)
    expect(care.cures).toBe(true)
    expect(home.huts.some((hut) => fire.light(hut, home, 'world'))).toBe(true)
    const [{ hut }] = fire.burning
    pilot.put({ col: hut.col, row: hut.row + 16 }, null)
    pilot.face = 'back'
    expect(hands.answerers.ahead('water', pilot)).not.toBeNull()
    expect(care.cures).toBe(false)
    expect(new GroundCues(scene, l.input, () => undefined).cues().map((k) => k.act)).not.toContain('mend')
    presses(l)
    l.go(1.2)
    expect(hands.held.item).toBeNull()
    expect(hurts(l).any).toBe(true)
  }, null)
})

test('for a scrape he does not spend what he bears', () => {
  withWorker((worker) => {
    const l = landing(worker)
    l.go(40, () => l.scene.phase === 'foot')
    l.go(3)
    walks(l, 60)
    hurts(l).struck('fall', 0.4)
    bears(l, 'gourd')
    expect(l.scene.ashore.care.cures).toBe(false)
  })
})

test('a hurt leg makes him slower by a little, and he still gets there', () => {
  withWorker((worker) => {
    const l = landing(worker)
    l.go(40, () => l.scene.phase === 'foot')
    l.go(3)
    const { pilot } = l.scene.afoot
    const took = (leg: number): number => {
      walks(l, 40)
      hurts(l).marks.leg = leg
      const [from, to] = [pilot.col, pilot.col + 60]
      pilot.goal = { col: to, row: pilot.row }
      let s = 0
      l.go(12, () => {
        s += 1 / 30
        return pilot.goal === null || pilot.col > from + 50
      })
      expect(pilot.col).toBeGreaterThan(from + 45)
      return s
    }
    const [well, lame] = [took(0), took(0.9)]
    expect(lame / well).toBeGreaterThan(1.05)
    expect(lame / well).toBeLessThan(1.4)
  })
})

test('while he lies there no key and no button does anything', () => {
  withWorker((worker) => {
    const l = landing(worker)
    const { scene, input, go } = l
    go(40, () => scene.phase === 'foot')
    go(3)
    walks(l, 60)
    const { afoot: { pilot, springs }, works: { hands, bench: { yard } }, glass, voyage } = scene
    bears(l, 'gourd')
    go(0.5)
    Object.assign(hurts(l).marks, { glass: 0.6, sleeve: 0.6, leg: 0.6 })
    hurts(l).struck('fall', 0.7)
    go(0.1)
    const { dropped } = scene.ashore
    expect([scene.ashore.falling.on, dropped?.kind ?? yard.things.at(-1)?.kind]).toEqual([true, 'gourd'])
    const at = { col: pilot.col, row: pilot.row }
    const { fresh, keys } = input as unknown as { fresh: Set<string>; keys: Set<string> }
    const seeks = voyage.seeks.bind(voyage)
    let heard = 0
    voyage.seeks = (will) => {
      heard++
      return seeks(will)
    }
    let shot = 0
    hands.shoots = () => void shot++
    for (const code of ['KeyE', 'KeyF', 'KeyQ', 'Space', 'KeyD']) {
      fresh.add(code)
      keys.add(code)
      go(0.2)
      keys.delete(code)
      fresh.clear()
    }
    Object.assign(input, { aim: true, held: true, clicked: true, grips: true, gripped: true })
    go(0.2)
    Object.assign(input, { aim: false, held: false, clicked: false, grips: false, gripped: false })
    expect(scene.ashore.falling.on).toBe(true)
    expect([hands.held.item, hands.errand, hands.busy, pilot.goal, springs.away, pilot.aloft]).toEqual([null, null, false, null, false, false])
    expect([glass.scan.up.x, shot, heard]).toEqual([0, 0, 0])
    expect(apart(pilot, at)).toBeLessThan(1)
    expect(yard.things.some((k) => k.kind === 'gourd')).toBe(true)
  })
})
