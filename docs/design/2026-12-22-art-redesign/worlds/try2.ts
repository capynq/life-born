import { finish, newFb, Sheet, todayGlobe, LIGHT, slotOf, type GlobeAsk } from './lib'
import { bake2, level } from './bake2'
import { drawWorld2 } from './shade2'
/* argv: R, then cls:seed[:tempK] ... ; today left, new right */
const R = +process.argv[2], asks = process.argv.slice(3).map((q) => { const [cls, seed, t] = q.split(':'); return { cls: cls as never, seed: +seed, R, tempK: t ? +t : undefined, name: `W${seed}` } as GlobeAsk })
const D = R * 2 + 12, k = 2, s = new Sheet(asks.length * D * k, D * 2 * k)
asks.forEach((a, i) => { const f = newFb(D * 2, D); todayGlobe(f, D / 2, D / 2, a); const slot = slotOf(a); drawWorld2(f, D * 1.5, D / 2, R, level(bake2(a), R), { light: LIGHT, rot: 40 / slot.day, axial: slot.tilt, season: slot.orbitSeasonAt(40) }); s.put(finish(f, k), 0, i * D * k) })
await s.save('try2.png')
