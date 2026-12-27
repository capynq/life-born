import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import type { RigPrep } from '../src/render/closeBodyRig'
import { Screen } from '../src/story/base/screen'
import { AllKeys } from '../src/story/hints/all/allKeys'
import { GroundCues } from '../src/story/hints/groundCues'
import { Input } from '../src/story/flight/input'
import type { Key } from '../src/story/hints/hints.constants'
import { samplePlanet } from '../src/surface'
import { begun, stayOf } from './helpers/postRig'
import { FALL, greenPrep, quietNews, withWorker } from './helpers/storyGround'
import { aboard } from './helpers/storyLow'
import { standInPage } from './helpers/storyRig'

const prep: RigPrep = { ...greenPrep, planet: samplePlanet('ocean', 4242), cls: 'ocean' }

/* She flies on until there is only sea about her. */
function atSea(what: (l: ReturnType<typeof aboard>) => void): void {
  withWorker((worker) => {
    const l = aboard(worker, quietNews({ prep }), { ...FALL, prep })
    const { scene, go, press, free } = l
    const { spot } = scene.here.ground!
    press('KeyA')
    go(40, () => scene.here.ground!.spot !== spot)
    go(30, () => scene.landfall.atSea)
    free()
    go(2)
    expect([scene.phase, scene.landfall.atSea]).toEqual(['low', true])
    what(l)
  })
}

describe('low over the open sea', () => {
  test('neither Space nor a click on the water brings her down: she dips and stays in the air', () => {
    atSea(({ scene, go, press, free, click }) => {
      const { ship } = scene
      const high = ship.z.x
      const dips = (): void => {
        let least = high
        go(3, () => {
          least = Math.min(least, ship.z.x)
          return false
        })
        expect(least).toBeLessThan(high - 3)
        expect([scene.phase, ship.goal]).toEqual(['low', null])
      }
      press('Space')
      go(0.1)
      free()
      dips()
      click(scene.here.x(ship.col + 120), scene.here.y(ship.row + 40, ship.col + 120))
      dips()
    })
  }, 90_000)

  test('nothing says that she can land, and a mark leads her to the nearest shore, where it goes out', () => {
    atSea(({ scene, input, go, press, free }) => {
      const { landfall, villages: { afar } } = scene
      const cues = new GroundCues(scene, input, () => undefined)
      const acts = (): string[] => {
        cues.step(1 / 30)
        return cues.cues().map((k) => k.act)
      }
      expect(acts()).not.toContain('land')
      expect([landfall.share, afar.share]).toEqual([1, 0])
      expect(landfall.shore({ col: 640, row: 360 })).toBeNull()
      go(150, () => {
        const { x, y } = landfall.to
        free()
        press(Math.abs(x) > Math.abs(y) ? (x > 0 ? 'KeyD' : 'KeyA') : y > 0 ? 'KeyS' : 'KeyW')
        return !landfall.atSea
      })
      expect(landfall.atSea).toBe(false)
      free()
      go(3)
      expect([scene.phase, landfall.share]).toEqual(['low', 0])
      expect(acts()).toContain('land')
      press('Space')
      go(40, () => scene.phase === 'foot')
      expect(scene.here.wet(scene.ship.col, scene.ship.row)).toBe(0)
    })
  }, 170_000)
})

describe('the key that sets her down', () => {
  let leavePage = (): void => undefined
  beforeAll(() => { leavePage = standInPage() })
  afterAll(() => leavePage())

  test('does nothing over the open sea, and the line of keys knows it', () => {
    const r = begun()
    const { landings } = stayOf(r)
    landings.land.landfall.atSea = true
    r.tick()
    expect(landings.idle).toBe('space')
  }, 100_000)

  test('is dim on the page of all keys', () => {
    const lit = (idle: Key | null): number => {
      const all = new AllKeys(new Input(new EventTarget() as HTMLElement, () => 1))
      all.see({ place: 'low', idle })
      all.open = true
      const s = new Screen()
      s.size(720, 450, false)
      for (let k = 0; k < 40; k++) {
        all.step(1 / 30)
      }
      all.paint(s)
      return s.px.reduce((sum, c) => sum + c, 0)
    }
    expect(lit('space')).toBeLessThan(lit(null))
  })
})
