import { describe, expect, test } from 'bun:test'
import type { Person } from '../src/story/village/folk/person'
import { THATCH } from '../src/story/fire/fire.constants'
import { hash } from '../src/story/base/math'
import { BLOW, CHARGE, ROD, ROD_PLACE, STUNS } from '../src/story/rod/rod.constants'
import { offBy } from '../src/story/village/lay/lie'
import type { Hut } from '../src/story/village/village'
import { standsBy, type Landing } from './helpers/storyByVillage'

const byVillage = (what: (l: Landing) => void): void => standsBy(what, [ROD, ROD_PLACE])

/* He holds F for so long, turned to the place that stands right of him, and lets go. */
function crack({ scene, go, input }: Landing, held: number): void {
  const { keys, fresh } = input as unknown as Record<'keys' | 'fresh', Set<string>>
  scene.works.hands.rod.full = 1
  go(BLOW.rest + 0.1)
  scene.afoot.pilot.look = 0
  keys.add('KeyF')
  fresh.add('KeyF')
  go(held)
  keys.delete('KeyF')
  go(0.4)
}

/* A house alone before the rod: its people are out of the way. */
function before(l: Landing, isIt: (hut: Hut) => boolean): Hut {
  const { hamlets } = l.scene.here.ground!
  const hut = hamlets[0].huts.find(isIt)!
  l.scene.villages.folk.all.forEach((k) => (k.hidden = true))
  Object.assign(l.scene.afoot.pilot, offBy(hut, -hut.r - 8, 0), { goal: null })
  return hut
}

const isDry = (hut: Hut): boolean => hash(hut.seed, 71) < THATCH.dry

describe('the rod by a village', () => {
  test('dry thatch catches from a whole blow and it is his deed; a tap lights none', () => {
    byVillage((l) => {
      const { fire } = l.scene.danger
      const hut = before(l, isDry)
      crack(l, 0.05)
      expect([l.scene.works.hands.rod.full < 1, fire.burning.length]).toEqual([true, 0])
      crack(l, 1)
      expect(fire.burns(hut)?.lit.by).toBe('pilot')
    })
  })

  test('a storm by itself sets no house alight', () => {
    byVillage((l) => {
      const { scene } = l
      const hut = before(l, isDry)
      const [roof] = scene.works.hands.answerers.around('shock', hut, 1).filter((k) => k.at === hut)
      const blow = { force: 'shock', at: hut, dir: { x: 1, y: 0 }, reach: 0, strength: 1 } as const
      for (let n = 0; n < 20; n++) {
        roof.hit({ ...blow, by: 'world' }, 0.1)
      }
      expect(scene.danger.fire.burning.length).toBe(0)
      roof.hit({ ...blow, by: 'pilot' }, 0.1)
      expect(scene.danger.fire.burns(hut)?.lit.by).toBe('pilot')
    })
  })

  test('one it strikes is hurt and the village minds; what comes weak through water only startles', () => {
    byVillage((l) => {
      const { scene } = l
      const who: Person = scene.villages.folk.all.find((k) => !k.hidden)!
      const hurts = (): number => (scene.deeds.state ?? []).filter((k) => k.what === 'hurt' && k.by === 'pilot').length
      const stand = (): void => void Object.assign(scene.afoot.pilot, offBy(who, -18, 0), { goal: null })
      const [weak] = scene.works.hands.answerers.around('shock', who, 1).filter((k) => k.at === who)
      weak.hit({ force: 'shock', at: who, dir: { x: 1, y: 0 }, reach: 0, strength: STUNS - 0.1, by: 'pilot' }, 0.1)
      expect([who.hurt, hurts()]).toEqual([undefined, 0])
      stand()
      crack(l, 1)
      expect(scene.works.hands.rod.full).toBeLessThan(1 - CHARGE.full + 0.1)
      expect(who.hurt?.by).toBe('pilot')
      expect(hurts()).toBeGreaterThan(0)
    })
  })
})
