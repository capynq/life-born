import { finish, newFb, Sheet } from './lib'
import { drawSystem } from '/private/tmp/claude-501/s/162941065142/scratchpad/fastage/tree/src/render/planetSystem'
import { systemOfStar } from '/private/tmp/claude-501/s/162941065142/scratchpad/fastage/tree/src/systems'
import { drawSystem2 } from './sys2'
const asks: [number, number, number][] = [[848,14,150],[575,3,280],[77,9,400]]
const s = new Sheet(3 * 730, 2170)
asks.forEach(([id,m,z], i) => { const sp = systemOfStar(5, id, m as never); [0,1,2].forEach((v) => { const fb = newFb(240, 240); if (v === 0) drawSystem(fb, 120, 120, z, sp, m, 40, { emissive: true }); else drawSystem2(fb, 120, 120, z, sp, m, 40, id, v === 1 ? 1 : 1.5); s.put(finish(fb, 3), v * 725, i * 730) }) })
await s.save('try5.png')
