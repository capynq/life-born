import { Sheet } from './lib'
import { sky } from './today'
import { NewStar, type Look } from './nclose'
import { starSurfaceLook } from './src/render/closeStarLook'
export const look = (mass: number, omega: number, id: number, giant = false): Look => { const l = starSurfaceLook({ id, mass, giant, omega }); return { tempK: l.tempK, spotCover: l.spotCover, giant, oblate: l.oblate, seed: id } }
export const CASES: [string, Look][] = [['M2.5', look(2.5, 1.2e-6, 11)], ['M6', look(6, 2e-6, 2)], ['M10.5', look(10.5, 3.9e-6, 3)], ['M20', look(20, 1.4e-4, 5)], ['M60', look(60, 1.1e-5, 6)], ['GIANT', look(9, 1e-7, 7, true)]]
export const starPanel = (l: Look, size: number, k: number, R: number, phase = 0.6, time = 3): ReturnType<typeof sky> => sky(size, size, k, (fb) => new NewStar().draw(fb, size / 2, size / 2, R, l, phase, time), { zoom: 9000 })
if (import.meta.main) {
  const s = new Sheet(1960)
  CASES.forEach(([, l], i) => s.put(starPanel(l, 270, 2, 92), (i % 2) * 540, Math.floor(i / 2) * 542))
  CASES.forEach(([, l], i) => s.put(starPanel(l, 60, 3, 14), i * 180, 1628))
  await s.save('t-b.png')
  const n = new NewStar(); n.prepare(CASES[2][1]); console.log('bake', n.bakeMs)
}
