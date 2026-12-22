import { finish, newFb, Sheet, slotOf, type GlobeAsk } from './lib'
import { next } from './kit'
const D = 120, cls = process.argv[2], s = new Sheet(3 * 2 * D * 1, 5 * 240)
const hit: string[] = []
for (let i = 0; i < 30; i++) { const seed = 200 + i; const a: GlobeAsk = { cls: cls as never, seed, R: 26, name: `W${seed}` }; if (slotOf(a).current!.rings) hit.push(String(seed)) }
console.log('ringed', hit.join(' '))
for (let r = 0; r < 3; r++) for (let c = 0; c < 10; c++) { const seed = 200 + r * 10 + c, fb = newFb(120, 60); [0.1, 0.6].forEach((f, k) => next(fb, 30 + k * 60, 30, { cls: cls as never, seed, R: 26, name: `W${seed}`, f })); const p = finish(fb, 2); s.put(p, (c % 5) * 240, (r * 2 + (c / 5 | 0)) * 120); s.say(String(seed), (c % 5) * 240 + 2, (r * 2 + (c / 5 | 0)) * 120 + 2, 2) }
await s.save(`pick-${cls}.png`)
