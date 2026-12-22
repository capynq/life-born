import { Sheet } from './lib'
import { drawNeutron } from './nn'
import { drawHole } from './nh'
import { panel } from './view'
import { NV } from './t2'
import { HOLES } from './variants'
const s = new Sheet(1300)
;[0, 1.5, 3, 4.5].forEach((t, i) => { s.put(panel(88, 60, 3, (fb) => drawNeutron(fb, 44, 30, { ...NV[4][1](24), t })), i * 270, 0); s.put(panel(88, 60, 3, (fb) => drawNeutron(fb, 44, 30, { ...NV[5][1](24), t })), i * 270, 190); s.put(panel(88, 40, 3, (fb) => drawNeutron(fb, 44, 20, { ...NV[4][1](14), heat: [1 - 1e-3, 0.4, 0.4, 0.1][i], t: 1 })), i * 270, 380) })
s.put(panel(178, 130, 3, (fb) => drawHole(fb, 89, 65, HOLES[0].make(18, 1))), 0, 510); s.put(panel(178, 130, 3, (fb) => drawHole(fb, 120, 85, HOLES[5].make(12, 1))), 540, 510)
s.put(panel(178, 120, 3, (fb) => drawHole(fb, 89, 60, HOLES[0].make(24, 3))), 0, 910); s.put(panel(178, 120, 3, (fb) => drawHole(fb, 89, 60, HOLES[4].make(16, 1))), 540, 910)
await s.save('t3.png')
