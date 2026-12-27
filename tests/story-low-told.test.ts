import { describe, expect, test } from 'bun:test'
import type { Act, Cue } from '../src/story/hints/cue'
import { GroundCues } from '../src/story/hints/groundCues'
import { FirstLook } from '../src/story/hints/near/firstLook'
import { Irons } from '../src/story/hints/near/irons'
import { Road } from '../src/story/hints/road/road'
import type { Phase } from '../src/story/land/landScene'
import { Lore } from '../src/story/lore/lore'
import { withWorker } from './helpers/storyGround'
import { aboard } from './helpers/storyLow'

const DT = 1 / 30

describe('what is told of the low flight', () => {
  test('over the end of a ground is no landing, and each ground is looked at once, as he first stands on it', () => {
    withWorker((worker) => {
      const { scene, go, input, press, free } = aboard(worker)
      const done: string[] = []
      const cues = new GroundCues(scene, input, (act) => done.push(act))
      const look = new FirstLook(scene, { times: () => 0 }, new Irons(scene), false)
      let looks = 0
      const lands = (): number => done.filter((act) => act === 'land').length
      const steps = (): void => {
        const was = look.on
        cues.step(DT)
        look.step(DT)
        looks += look.on && !was ? 1 : 0
      }
      const stands = (secs: number): void => {
        for (let t = 0; t < secs; t += DT) {
          steps()
        }
      }
      const phase = (to: Phase): void => {
        scene.phase = to
        steps()
      }
      const over = (code: string): number => {
        const { spot } = scene.here.ground!
        press(code)
        go(60, () => {
          steps()
          return scene.here.ground!.spot !== spot
        })
        free()
        return spot
      }
      scene.afoot.pilot.climb = 0
      phase('foot')
      stands(20)
      const [first, once] = [lands(), looks]
      expect(once).toBe(1)
      phase('aboard')
      const from = over('KeyD')
      expect(scene.here.ground!.spot).not.toBe(from)
      stands(2)
      expect([lands(), looks]).toEqual([first, once])
      over('KeyA')
      expect(scene.here.ground!.spot).toBe(from)
      expect([lands(), looks]).toEqual([first, once])
      phase('set')
      phase('foot')
      stands(2)
      expect([lands(), looks]).toEqual([first + 1, once])
    })
  }, 60_000)

  test('its one tip comes aboard, once he knows the way up, and not a second time once he flew low', () => {
    const lore = new Lore()
    const at = (act: Act): Cue => ({ act, x: 100, y: 100 })
    const told = (road: Road, secs: number): Set<Act> => {
      const all = new Set<Act>()
      for (let t = 0; t < secs; t += DT) {
        road.step(DT, { place: 'aboard', busy: false, cues: [at('sleep'), at('lift'), at('rise'), at('out')] })
        if (road.tip !== null) {
          all.add(road.tip.act)
        }
      }
      return all
    }
    for (const act of ['light', 'go', 'land', 'walk', 'take', 'set', 'weld', 'aboard'] as const) {
      lore.did(act)
    }
    expect([...told(new Road(lore), 10)]).toEqual(['rise'])
    lore.did('rise')
    const road = new Road(lore)
    expect([...told(road, 10)]).toEqual(['lift'])
    lore.did('lift')
    road.did('lift')
    expect(told(road, 120).has('lift')).toBe(false)
  })
})
