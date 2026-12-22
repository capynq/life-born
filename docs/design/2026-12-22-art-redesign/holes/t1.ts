import { Sheet } from './lib'
import { drawHole, FIRE, BLUE, type Hole } from './nh'
import { panel } from './view'
import { C } from './src/render/palette'
const ax = -Math.PI / 2 + 0.45, t = Number(process.argv[2] ?? 1.3)
const SUNNY = [C.indigo, C.ocean, C.steel, C.starBlue, C.starWhiteBlue, C.white, C.white]
const V: [string, Partial<Hole>][] = [['quiet', { lambda: 0 }], ['trickle', { lambda: 0.002 }], ['feed', { lambda: 0.2 }], ['jets', { lambda: 0.5, jet: 1 }], ['mate', { lambda: 0.05, stellar: true }], ['torn', { lambda: 0.3, torn: { angle: 0.6, fall: 1, tone: SUNNY } }]]
const s = new Sheet(1700)
V.forEach(([n, v], i) => { const x = (i % 3) * 360, y = Math.floor(i / 3) * 850
  const mk = (r: number): Hole => ({ r, axis: ax, t, lambda: 0, ...v, ...(n === 'mate' ? { mate: { x: -r * 7.6 * Math.cos(0.45), y: -r * 7.6 * Math.sin(0.45), r: r * 1.8, tone: FIRE } } : {}) }) as Hole
  s.put(panel(58, 40, 3, (fb) => drawHole(fb, 29, 20, mk(2.7))), x, y); s.put(panel(58, 40, 3, (fb) => drawHole(fb, 29, 20, mk(n === 'mate' ? 1.05 : 4))), x + 178, y)
  s.put(panel(118, 100, 3, (fb) => drawHole(fb, 59, 50, mk(10))), x, y + 124); s.put(panel(178, 140, 2, (fb) => drawHole(fb, 89, 70, mk(24))), x, y + 430); s.say(n, x + 8, y + 720, 3) })
void C, BLUE
await s.save(`t1${process.argv[3] ?? ''}.png`)
