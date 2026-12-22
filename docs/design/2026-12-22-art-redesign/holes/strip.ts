import { Sheet } from './lib'
import { drawHole } from './nh'
import { drawNeutron } from './nn'
import { panel } from './view'
import { HOLES, STARS } from './variants'
const s = new Sheet(11 * 230), ts = [0, 1.2, 2.4, 3.6, 4.8]
HOLES.forEach((v, j) => ts.forEach((t, i) => s.put(panel(106, 74, 2, (fb) => drawHole(fb, v.key === 'companion' ? 66 : 53, v.key === 'companion' ? 42 : 37, v.make(v.key === 'companion' ? 6 : 8, t))), i * 216, j * 230)))
HOLES.forEach((v, j) => ts.forEach((t, i) => s.put(panel(52, 24, 3, (fb) => drawHole(fb, 26, 12, v.make(v.key === 'companion' ? 1.02 : 2.7, t))), i * 216, j * 230 + 150)))
STARS.forEach((v, j) => ts.forEach((t, i) => { s.put(panel(106, 74, 2, (fb) => drawNeutron(fb, 53, 37, v.make(6, t))), i * 216, (j + 6) * 230); s.put(panel(52, 24, 3, (fb) => drawNeutron(fb, 26, 12, v.make(1, t))), i * 216, (j + 6) * 230 + 150) }))
await s.save('strip.png')
