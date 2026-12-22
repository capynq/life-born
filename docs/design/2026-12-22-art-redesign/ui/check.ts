import { emblemSmall, emblemLarge, bitsOf, rows, CIV_ICONS, HUE, PAL } from './today'
import { PALETTE_HEX } from '../../fastage/tree/src/render/palette'
import { CIV_INK_HEX } from '../../fastage/tree/src/render/civInk'
const real = await Bun.file('real.json').json()
const diff = (a: any, b: any): number => { let n = 0; for (let i = 0; i < a.d.length; i += 4) if (a.d[i + 3] !== b.d[i + 3] || (a.d[i + 3] && (a.d[i] !== b.d[i] || a.d[i + 1] !== b.d[i + 1] || a.d[i + 2] !== b.d[i + 2]))) n++; return n }
for (const civ of [3, 11]) console.log(civ, diff(emblemSmall(7, civ, '#2fb351', civ % 4), real[`e-7-${civ}-false`]), diff(emblemLarge(7, civ, '#2fb351', civ % 4), real[`e-7-${civ}-true`]))
console.log('stars icon', diff(rows(CIV_ICONS.stars), real.stars), 'hues', HUE)
let sparse = 0, distinct = new Set<number>(), eye = 0
for (let c = 0; c < 4096; c++) { const b = bitsOf(2, c) & 0xfff; distinct.add(b); let n = 0; for (let k = 0; k < 12; k++) n += (b >> k) & 1; if (n <= 3) sparse++ }
console.log('distinct of 4096', distinct.size, 'with 3 or fewer cells', sparse / 4096)
/* mean nearest neighbour hamming distance among 50 civs */
let tot = 0; for (let a = 0; a < 50; a++) { let m = 99; for (let b = 0; b < 50; b++) if (a !== b) { let x = (bitsOf(2, a) ^ bitsOf(2, b)) & 0xfff, n = 0; while (x) { n += x & 1; x >>= 1 } m = Math.min(m, n) } tot += m } console.log('mean nearest neighbour among 50, of 12 cells', tot / 50)
const all = new Set([...PALETTE_HEX, ...CIV_INK_HEX].map((s) => s.toLowerCase())); console.log('PAL in game palette', Object.values(PAL).filter((h) => all.has(h)).length, 'of', Object.keys(PAL).length)
