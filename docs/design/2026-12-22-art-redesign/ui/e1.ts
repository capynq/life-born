import { Img } from './img'
import { CHARGE, shield, BOOK, peopleOf, type World } from './emblem'
const o = new Img(1080, 640); let i = 0
for (const [w, list] of Object.entries(BOOK)) for (const c of [...list]) { const p = { world: w as World, charge: c, hue: i % 8, pattern: i % 4, stars: i % 2 === 0 }; o.put(shield(p, true), 10 + (i % 8) * 132, 10 + Math.floor(i / 8) * 150, 8); o.put(shield(p, false), 10 + (i % 8) * 132, 10 + Math.floor(i / 8) * 150 + 130, 2); i++ }
for (const c of ['eye', 'moon', 'star', 'spiral']) { o.put(shield({ world: 'land', charge: c, hue: i % 8, pattern: 0 }, true), 10 + (i % 8) * 132, 10 + Math.floor(i / 8) * 150, 8); i++ }
for (const c of ['fish', 'stag', 'tree']) { o.put(shield({ world: 'land', charge: c, hue: i % 8, pattern: 0, split: true }, true), 10 + (i % 8) * 132, 10 + Math.floor(i / 8) * 150, 8); i++ }
for (const c of ['tree', 'octopus']) { o.put(shield({ world: 'sea', charge: c, hue: i % 8, pattern: 0, ended: true }, true), 10 + (i % 8) * 132, 10 + Math.floor(i / 8) * 150, 8); i++ }
const ws: World[] = ['land', 'sea', 'ice', 'dry', 'land', 'sea']
for (let c = 0; c < 48; c++) { const p = peopleOf(2, c, ws[(c * 7) % 6], (c * 3) % 8, c % 4); p.stars = c % 3 === 0; o.put(shield(p, true), 16 + (c % 24) * 42, 600 + 9999 + Math.floor(c / 24) * 60, 2); o.put(shield(p, false), 22 + (c % 24) * 42, 9999 + Math.floor(c / 24) * 30, 2) }
o.save('e1.png')
