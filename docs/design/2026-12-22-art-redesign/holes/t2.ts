import { Sheet } from './lib'
import { drawNeutron, type Neutron } from './nn'
import { panel } from './view'
const t = Number(process.argv[2] ?? 1.1)
export const NV: [string, (R: number) => Neutron][] = [
  ['newborn', (R) => ({ R, t: 0, axis: -2.0, tilt: 0.42, turn: 2, beam: 0.9, nebula: 1, heat: 1, reach: R < 2 ? 13 : R * 6 })],
  ['pulsar', (R) => ({ R, t: 0, axis: -1.9, tilt: 0.3, turn: 2, beam: 1, loops: 'thin', heat: 1, reach: R < 2 ? 13 : R * 8 })],
  ['spun up', (R) => ({ R, t: 0, axis: -1.2, tilt: 0.36, turn: 2, beam: 1, blur: 1, ring: 1, heat: 1, reach: R < 2 ? 12 : R * 6 })],
  ['magnetar', (R) => ({ R, t: 0, axis: -1.8, tilt: 0.35, turn: 1, loops: 'bright', flare: 1, heat: 1, reach: R * 5 })],
  ['quiet', (R) => ({ R, t: 0, axis: -1.9, tilt: 0.35, turn: 1, heat: 0.4, reach: R * 2 })],
  ['ancient', (R) => ({ R, t: 0, axis: -1.9, tilt: 0.35, turn: 1, heat: 0.1, reach: R * 2 })]]
if (import.meta.main) {
  const s = new Sheet(1500)
  NV.forEach(([n, v], i) => { const x = (i % 3) * 360, y = Math.floor(i / 3) * 750, g = (R: number): Neutron => ({ ...v(R), t })
    s.put(panel(58, 34, 3, (fb) => drawNeutron(fb, 29, 17, g(1))), x, y); s.put(panel(58, 34, 3, (fb) => drawNeutron(fb, 29, 17, g(3))), x + 178, y)
    s.put(panel(118, 56, 3, (fb) => drawNeutron(fb, 59, 28, g(5))), x, y + 106); s.put(panel(178, 200, 2, (fb) => drawNeutron(fb, 89, 100, g(16))), x, y + 280); s.say(n, x + 8, y + 690, 3) })
  await s.save('t2.png')
}
