import { expect, test } from 'bun:test'
import { Screen } from '../src/story/base/screen'
import { Drawing } from '../src/story/beasts/paint/drawing'
import { TURNS } from '../src/story/beasts/paint/paint.constants'
import { NearScreen } from '../src/story/land/near/nearScreen'
import { DT } from './helpers/storyAfoot'
import { landing, withWorker } from './helpers/storyGround'

/* What each frame of a whole herd costs, counted in drawings and never in time. */
test('a zoom step draws no more than a few of a herd anew in a frame, shows every one meanwhile, and soon all as they are', () => {
  const { draw } = Drawing.prototype
  const { stretch } = NearScreen.prototype
  let drawn: number[] = []
  let stretched = 0
  Drawing.prototype.draw = function (this: Drawing, ...a) {
    drawn.push(a[1])
    draw.apply(this, a)
  }
  NearScreen.prototype.stretch = function (this: NearScreen, ...a) {
    stretched++
    stretch.apply(this, a)
  }
  try {
    withWorker((worker) => {
      const { scene, go } = landing(worker)
      const still = { paint: () => undefined, open: false }
      Object.assign((Reflect.get(scene, 'ports') as { dash: object }).dash, { narrow: still, chart: still })
      scene.fit({ w: 720, h: 450 })
      go(40, () => scene.phase === 'foot')
      const p = new Screen()
      p.size(720, 450, false)
      Reflect.set(scene.beasts, 'threats', () => [])
      const [herd] = scene.beasts.herds
      let now = 0
      const frames = (z: number, n: number): Set<number> => {
        const fines = new Set<number>()
        for (let k = 0; k < n; k++) {
          scene.afoot.pilot.put(herd.middle(), null)
          scene.step(DT)
          Reflect.set(scene.near, 'to', Math.log(z))
          drawn = []
          scene.paint(p, now += DT)
          const points = drawn.filter((fine) => fine > 1)
          points.forEach((fine) => fines.add(fine))
          expect(points.length).toBeLessThanOrEqual(points.some((fine) => fine >= TURNS.near) ? TURNS.one : TURNS.most)
        }
        return fines
      }
      expect(herd.beasts.length).toBeGreaterThan(TURNS.most)
      frames(1, 60)
      frames(4, 120)
      for (const z of [7, 3, 7]) {
        stretched = 0
        /* The ground for a finer picture is made a few milliseconds a frame, so how soon that picture comes is the machine's; from then on it is counted. */
        let [began, k] = [-1, 0]
        for (let all = false; !all && k < 3000; k++) {
          const before = stretched
          if (frames(z, 1).has(z) && began < 0) {
            began = k
          }
          all = began >= 0 && stretched === before
        }
        expect(began).toBeGreaterThanOrEqual(0)
        expect(k - began).toBeLessThan(herd.beasts.length * 2 + 10)
        expect(stretched).toBeGreaterThan(herd.beasts.length)
      }
    })
  } finally {
    Drawing.prototype.draw = draw
    NearScreen.prototype.stretch = stretch
  }
}, 60_000)
