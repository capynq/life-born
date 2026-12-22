import { Sheet } from './lib'
import { tornAt } from './sheets'
const s = new Sheet(700)
;[0.1, 0.3, 0.5, 0.8, 1.1, 1.5, 2, 3].forEach((a, i) => { s.put(tornAt(a, 'map', 44, 60), i * 135, 0); s.put(tornAt(a, 16, 88, 80), (i % 4) * 270, 200 + (i >> 2) * 245) })
await s.save('t4.png')
