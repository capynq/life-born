import { finish, newFb, Sheet, todayGlobe } from './lib'
import type { PlanetClass } from '/private/tmp/claude-501/s/162941065142/scratchpad/fastage/tree/src/systems/types'
const CL: PlanetClass[] = ['temperate','ocean','super-earth','desert','barren','frozen','icy-ocean','lava','greenhouse','gas-giant','hot-jupiter','ice-giant','sub-neptune']
const s = new Sheet(CL.length * 246 + 60, 1480)
s.say('TODAY: EVERY CLASS, 5 SEEDS, R 56, 2X', 10, 14, 4)
CL.forEach((cls, r) => { const fb = newFb(740, 120); for (let c = 0; c < 5; c++) todayGlobe(fb, 74 + c * 148, 60, { cls, seed: 101 + c * 7, R: 56, name: `W${c}${cls}` }); s.put(finish(fb, 2), 0, 60 + r * 246); s.say(cls, 4, 64 + r * 246, 2) })
await s.save('inv-classes.png')
