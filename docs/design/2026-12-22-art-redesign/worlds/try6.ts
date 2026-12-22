import { Pairs, type Ask } from './kit'
const p = new Pairs(2600, 'TRY')
for (const [cls, seed] of [['barren',101],['barren',108],['barren',122],['barren',129],['desert',129],['desert',136]] as const) p.row([0,.25,.5,.75].map((f) => ({ cls: cls as never, seed, R: 21, name: 'W'+seed, f }) as Ask), 46)
await p.s.save('try6.png')
