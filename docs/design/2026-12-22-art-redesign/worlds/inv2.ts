import { finish, newFb, Sheet } from './lib'
import { drawSystem } from '/private/tmp/claude-501/s/162941065142/scratchpad/fastage/tree/src/render/planetSystem'
import { systemOfStar } from '/private/tmp/claude-501/s/162941065142/scratchpad/fastage/tree/src/systems'
const s = new Sheet(60 + 2 * 726, 1452)
s.say('TODAY: SYSTEM VIEW, ART PIXELS X3, ZOOM 150/280/400', 10, 14, 3)
const asks: [number, number, number][] = [[848,14,150],[575,3,280],[12,20,200],[77,9,400]]
asks.forEach(([id,m,z], i) => { const fb = newFb(240, 240); drawSystem(fb, 120, 120, z, systemOfStar(5, id, m as never), m, 40, { emissive: true }); s.put(finish(fb, 3), (i % 2) * 726, 60 + (i >> 1) * 726) })
await s.save('inv-system.png')
