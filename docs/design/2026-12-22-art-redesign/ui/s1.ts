import { Img, head, twins, cap, done, W, GOLD, DIM, INK, VOID } from './kit'
import { shield, BOOK, type People, type World } from './emblem'
import { emblemLarge, emblemSmall, HUE, hx } from './today'
const shot = Img.load('shots/late-world.png')
/* the rail emblem column: find each shield's top-left by its lit top row */
const near = (x: number, y: number): number => { const o = (y * shot.w + x) * 4; let b = 0, m = 1e9; HUE.forEach((h, k) => { const c = hx(h); const d = Math.abs(c[0] - shot.d[o]) + Math.abs(c[1] - shot.d[o + 1]) + Math.abs(c[2] - shot.d[o + 2]); if (d < m) { m = d; b = k } }); return m < 40 ? b : -1 }
/* the shields' point: row 15 of the emblem is fill ink from x 5 to 8 */
const found: { x: number; y: number; hue: number }[] = []
for (let y = 460; y < 1300; y++) { const x0 = 66; const h = near(x0 + 5 * 4 + 2, y); if (h >= 0 && near(x0 + 8 * 4 + 1, y) === h && near(x0 + 3 * 4, y) < 0 && near(x0 + 10 * 4 + 2, y) < 0) { found.push({ x: x0, y: y - 60, hue: h }); y += 40 } }
console.log(found)
export const crew: [World, string, number, boolean?][] = [['sea', 'octopus', 0], ['land', 'stag', 2], ['ice', 'snow', 1], ['dry', 'sun', 0], ['land', 'bird', 3], ['sea', 'whale', 1], ['land', 'stag', 0, true], ['ice', 'crystal', 2]]
const R0 = { x: 52, y: 452, w: 530, h: 104 * 6 + 4 }
const o = new Img(W, 2600)
let y = head(o, "1. SHIELDS OF PEOPLES", 'WHO THEY ARE, SEEN AT ONE LOOK')
y = twins(o, y)
o.put(shot, 0, y, 1, R0.x, R0.y, R0.w, R0.h); o.put(shot, 546, y, 1, R0.x, R0.y, R0.w, R0.h)
found.slice(0, 6).forEach((f, i) => { const [w, c, pt, sp] = crew[i]; const X = 546 + f.x - R0.x, Y = y + f.y - R0.y; const oo = (f.y * shot.w + 60) * 4; o.rect(X, Y, 56, 64, [shot.d[oo], shot.d[oo + 1], shot.d[oo + 2]]); o.put(shield({ world: w, charge: c, hue: f.hue, pattern: pt, split: sp, stars: true }, true), X, Y, 4) })
y = cap(o, 'THE LIST, AT REAL SIZE', y + R0.h)
const order: [World, string][] = []
const ws: World[] = ['land', 'sea', 'ice', 'dry']
for (let k = 0; k < 24; k++) { const w = ws[k % 4]; order.push([w, BOOK[w][Math.floor(k / 4) % BOOK[w].length]]) }
order[20] = ['land', 'flower']; order[21] = ['sea', 'spiral']; order[22] = ['ice', 'eye']; order[23] = ['dry', 'moon']
for (let k = 0; k < 24; k++) { const cx = 12 + (k % 6) * 87, yy = y + 8 + Math.floor(k / 6) * 92, hue = (k * 3 + Math.floor(k / 8)) % 8; o.put(emblemLarge(2, k, HUE[hue], k % 4), cx, yy, 5); o.put(shield({ world: order[k][0], charge: order[k][1], hue, pattern: (k >> 1) % 4, stars: k % 3 === 0 }, true), 555 + (k % 6) * 87, yy, 5) }
y = cap(o, '24 PEOPLES', y + 4 * 92 + 4)
for (let k = 0; k < 12; k++) { const hue = (k * 3 + Math.floor(k / 8)) % 8; o.put(emblemSmall(2, k, HUE[hue], k % 4), 14 + k * 44, y + 6, 4); o.put(shield({ world: order[k][0], charge: order[k][1], hue, pattern: 0 }, false), 557 + k * 44, y + 6, 4) }
y = cap(o, 'ON MAP TAGS', y + 44)
o.rect(0, y, W, 4, [20, 26, 46]); y += 16
o.mid('THE SHAPE IS THEIR HOME WORLD', 0, W, y, 5, GOLD); y += 52
;(['sea', 'land', 'ice', 'dry'] as World[]).forEach((w, i) => { const x = 270 * i + 58; o.put(shield({ world: w, charge: ['whale', 'tree', 'angler', 'beetle'][i], hue: [4, 0, 2, 6][i], pattern: 0 }, true), x, y, 11); o.mid(['SEA', 'LAND', 'ICE', 'DESERT'][i], 270 * i, 270, y + 190, 5) })
y += 246
o.mid('AND IT TELLS THEIR STORY', 0, W, y, 5, GOLD); y += 52
const fam: [string, string, Partial<People>][] = [['A PEOPLE', '', {}], ['AMONG THE', 'STARS', { stars: true }], ['BROKE', 'AWAY', { split: true, hue: 7, pattern: 2 }], ['GONE', '', { ended: true }]]
fam.forEach(([n, m, f], i) => { const x = 270 * i + 58; o.put(shield({ world: 'land', charge: 'stag', hue: 3, pattern: 0, ...f }, true), x, y, 11); o.mid(n, 270 * i, 270, y + 190, 4); o.mid(m, 270 * i, 270, y + 222, 4) })
y += 264
await done(o, y, 'sheet-shields')
