import { Pairs, type Ask } from './kit'
const p = new Pairs(3000, 'TRY')
const hits = [{ lat: 0.35, lon: -0.35, radiusCells: 7 }, { lat: -0.2, lon: 0.45, radiusCells: 3.5 }]
for (const [cls, seed, f] of [['desert',129,0],['desert',129,.5],['desert',136,.25],['barren',108,.25],['temperate',101,.5]] as const) p.row([0.05,60,9000].map((now) => ({ cls: cls as never, seed, R: 28, name: 'W'+seed, f, hits: hits.map((h) => ({ ...h, lon: h.lon + Math.PI * 2 * f + Math.PI / 2 - 0.2, now, age: now / 60 })) }) as Ask), 62)
await p.save('try7.png')
