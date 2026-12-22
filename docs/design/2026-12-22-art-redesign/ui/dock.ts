/* Redesign 3: dock glyphs at 10x10 in three or four palette tones, button states, a clock track that is a small picture per band, and the weak 9x9 rail icons. */
import { C, PALETTE_RGB } from '../../fastage/tree/src/render/palette'
import { bayer } from '../../fastage/tree/src/render/dither'
import { hash32, pic, setPx, type Pic, type RGB } from './today'
const rgb = (c: number): RGB => [PALETTE_RGB[c * 3], PALETTE_RGB[c * 3 + 1], PALETTE_RGB[c * 3 + 2]]
export const TONE: Record<string, number> = { w: C.white, m: C.mist, h: C.haze, d: C.slate, n: C.navy, k: C.void, c: C.cyan, i: C.ice, t: C.teal, g: C.grass, f: C.forest, y: C.starYellow, p: C.starPale, o: C.starOrange, r: C.starRed, e: C.ember, v: C.violet, q: C.orchid, l: C.lilac ?? C.haze, b: C.ocean, u: C.oceanDeep, s: C.oceanShallow, a: C.sand }
const S = (r: string): string[] => r.trim().split(/\s+/)
export const DOCK: Record<string, string[]> = {
  play: S('.......... ..pp...... ..yypp.... ..yyyypp.. ..yyyyyyp. ..yyyyyyo. ..yyyyoo.. ..yyoo.... ..oo...... ..........'),
  pause: S('.......... .www..www. .wmm..wmm. .wmm..wmm. .wmm..wmm. .wmm..wmm. .wmm..wmm. .wmm..wmm. .hhh..hhh. ..........'),
  slower: S('.......... ....w....w ...wm...wm ..wm...wm. .wm...wm.. .mh...mh.. ..mh...mh. ...mh...mh ....h....h ..........'),
  faster: S('.......... w....w.... mw...mw... .mw...mw.. ..mw...mw. ..hm...hm. .hm...hm.. hm...hm... h....h.... ..........'),
  resetSpeed: S('.......... .yy....... .yy..w.... .yy.wm.... .yywwwwww. .yymmmmmm. .yy.hm.... .yy..h.... .yy....... ..........'),
  darkMatter: S('..v....v.. .vqv..vqv. ..v.vv.v.. ...vqqv... .vvqwwqvv. v.vqwwqv.v ...vqqv... .v..vv..v. vqv....vqv .v......v.'),
  planets: S('...sssg... ..sssggb.. .ssggbbbu. .sggbbbbu. yysgbbbuyy oyyyyyyyyo .boooooou. .bbgbuuuu. ..bbuuuu.. ...uuuu...'),
  zoomOut: S('..wwww.... .wuuuuw... wuuuuuuw.. wuwwwwuw.. wuwwwwuw.. wuuuuuuw.. .wuuuuw... ..wwwwoo.. .......ooo ........oe'),
  zoomIn: S('..wwww.... .wuyyuw... wuuyyuuw.. wyyyyyyw.. wyyyyyyw.. wuuyyuuw.. .wuyyuw... ..wwwwoo.. .......ooo ........oe'),
  dive: S('....ww.... ....ww.... .w..ww..w. .ww.ww.ww. ..wwwwww.. ...wwww... ....ww.... ..sssggs.. .sggsssgb. sggbbssbbu'),
  nextWorld: S('.......... ......w... ......ww.. .wwwwwwww. .mmmmmmmmw ......wm.. .sgg..w... sggbb..... sbbgu..... .buu......'),
  reset: S('ww......ww w........w ...hhhh... ..h.yy.h.. .h.yppy.h. .h.yppy.h. ..h.yy.h.. ...hhhh... w........w ww......ww'),
  gear: S('....ww.... .ww.ww.mm. .wwwwwwmm. ..wwmmmh.. wwwm..mhhh wwwm..mhhh ..mmhhhh.. .mmmhhhhh. .mm.hh.hh. ....hh....'),
  help: S('...yyyy... ..yyyyyy.. .yyo..oyy. .oo...yyy. .....yyo.. ....yyo... ....oo.... .......... ....yy.... ....oo....'),
  codex: S('.oo....oo. oaaaooaaao oannaaanno oaaaaaaaao oannaaanno oaaaaaaaao oannaaanno oaaaaaaaao .ooaooaoo. ...oeeo...'),
  star: S('....pp.... ....pp.... ...pyyp... pppyyyyppp .pyyyyyyo. ..yyyyyo.. ..yyyyyo.. .yyyooyyo. .yoo..ooo. oo......oo'),
  log: S('.......... rr.wwwwww. rr........ .......... gg.wwwwwww gg........ .......... bb.wwwww.. bb........ ..........'),
  calendar: S('..m....m.. rrrrrrrrrr rwrrrrrrwr wwwwwwwwww wmwwmwwmww wwwwwwwwww wmwwywwmww wwwwwwwwwm wmwwmwwmmm hhhhhhhhhh'),
  follow: S('....ww.... ....ww.... ..cccccc.. ..c....c.. wwc.yy.cww wwc.yy.cww ..c....c.. ..cccccc.. ....ww.... ....ww....'),
}
export function glyph10(name: string, state: 'on' | 'off' = 'on'): Pic {
  const o = pic(10, 10)
  DOCK[name].forEach((r, y) => [...r].forEach((ch, x) => { if (ch === '.') return; const c = rgb(TONE[ch]); if (state === 'off') { const g = Math.round((c[0] + c[1] + c[2]) / 3 * 0.42); setPx(o, x, y, [g, g + 3, g + 14]) } else setPx(o, x, y, c) }))
  return o
}
export const RAIL: Record<string, [string[], string]> = {
  stars: [S('.i....... iwi....p. .i.c..pyp ....c..o. ..c.py... ....pwy.. .ic.yo.ic iwi...ciw .i.....ic'), 'AMONG STARS'],
  dark: [S('nnnndnnnn ndnnnnnpn nnnnnnnnn nnkknnnnn nnkknkkkn nkkkkkkkk nkkkkyakk kkkkkaakk kkkkkkkkk'), 'DARK AGE'],
  stagnation: [S('.aaaaaaa. ..w...w.. ..wo.ow.. ...woo... ....o.... ...w.w... ..w...w.. ..wooow.. .aaaaaaa.'), 'STUCK'],
  crown: [S('......... y...y...y yy.ppp.yy yyyyyyyyp yyryyyryy yyyyyyyyo oooooooo. ooooooooo .........'), 'UNITED'],
  brink: [S('...oyyo.. .oyypyyo. .yppwppy. .oyypyyo. ..oowoo.. ....w.... ...ooy... ..oooyy.. .eeooooy.'), 'ON THE BRINK'],
  moon: [S('..mmmm... .mwwmmm.. mwwmmhmm. mwmmmmmmh mmmhhmmmh mmmhhmmhh mmmmmmhh. .hmmhhhd. ..hhhd...'), 'MOON'],
}
export function rail9(name: string): Pic { const o = pic(9, 9); RAIL[name][0].forEach((r, y) => [...r].forEach((ch, x) => { if (ch !== '.') setPx(o, x, y, rgb(TONE[ch])) })); return o }
/* 112 x 14 art: the four bands as one strip of pictures. from/to are the real band edges. */
export const BANDS = [[1, 20], [20, 44], [44, 76], [76, 111]] as const
export function track(knob: number, current: number, mark = true): Pic {
  const W = 112, H = 14, o = pic(W, H), fb = new Uint8Array(W * H)
  const u = (s: number, k: number): number => hash32(s, k) / 4294967296
  const put = (b: number, x: number, y: number, c: number, a = 1): void => { x = Math.round(x); y = Math.round(y); if (x < BANDS[b][0] || x >= BANDS[b][1] - 1 || y < 1 || y > 11 || a <= bayer(x, y)) return; fb[y * W + x] = c }
  const ramp = (r: number[], t: number, x: number, y: number): number => { const v = Math.min(0.999, Math.max(0, t)) * (r.length - 1), i = Math.floor(v); return v - i > bayer(x, y) ? r[i + 1] : r[i] }
  const fill = (b: number, f: (x: number, y: number) => number): void => { for (let y = 1; y <= 11; y++) for (let x = BANDS[b][0]; x < BANDS[b][1] - 1; x++) fb[y * W + x] = f(x, y) }
  fill(0, () => C.void); for (const [r, c] of [[6, C.slate], [10.5, C.slate], [15, C.navy]] as const) for (let k = 0; k < 200; k++) { const a = (k / 200) * 6.283; put(0, 2 + r * Math.cos(a), 6 + r * 0.62 * Math.sin(a), c) }
  for (let y = -3; y <= 3; y++) for (let x = -3; x <= 3; x++) if (x * x + y * y < 10) put(0, 2 + x, 6 + y, x * x + y * y < 5 ? C.starPale : C.starYellow)
  for (const [x, y, c, d] of [[8, 4, C.sand, C.rock], [12, 8, C.oceanShallow, C.oceanMid], [16, 4, C.peach, C.rust]] as const) { put(0, x, y, c); put(0, x + 1, y, c); put(0, x, y + 1, c); put(0, x + 1, y + 1, d) }
  fill(1, (x, y) => ramp([C.deep, C.indigo, C.plum, C.rust], y / 12, x, y))
  for (let x = 20; x < 44; x++) { const g = Math.floor(x / 3), h = x < 26 ? 2 : 2 + Math.floor(u(77, g) * 5) + Math.floor((x - 24) / 8); for (let y = 12 - h; y < 12; y++) put(1, x, y, x % 3 === 2 ? C.abyss : y % 2 === 0 && u(31, x * 9 + y) < 0.6 ? C.starYellow : C.slate) }
  for (const [x, y, c] of [[22, 9, C.rust], [23, 9, C.rust], [21, 10, C.sand], [22, 10, C.sand], [23, 10, C.sand], [24, 10, C.sand], [40, 2, C.white], [41, 1, C.white]] as const) put(1, x, y, c)
  fill(2, (x, y) => { const n = Math.sin(x * 0.42) + Math.cos(y * 0.6 + x * 0.21) + u(5, (x >> 1) * 40 + (y >> 1)) * 0.8; return ramp([C.void, C.plum, C.violet, C.orchid], 0.2 + n * 0.24, x, y) })
  for (const [cx, cy, r, a, b2] of [[50, 6, 2, C.white, C.starBlue], [59, 4, 1, C.starPale, C.starYellow], [68, 7, 3.2, C.ember, C.starRed]] as const) { for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) if (x * x + y * y <= r * r + 0.5) put(2, cx + x, cy + y, x * x + y * y <= (r - 1) ** 2 ? a : b2); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (r < 3) put(2, cx + dx * (r + 1), cy + dy * (r + 1), b2) }
  fill(3, () => C.void)
  for (const [cx, cy, R, sq, ph, warm] of [[85, 6, 8.5, 0.62, 0.6, 0], [103, 6, 7, 0.66, 3.4, 1]] as const) for (let y = 1; y < 12; y++) for (let x = 77; x < 110; x++) { const dx = x - cx, dy = (y - cy) / sq, r = Math.hypot(dx, dy) / R; if (r > 1) continue; const arm = 0.5 + 0.5 * Math.cos(2 * (Math.atan2(dy, dx) - ph - 2.4 * Math.log(r + 0.12))), l = Math.exp(-r * 1.3) * (0.3 + arm); if (r < 0.28) put(3, x, y, C.starPale); else if (l > 0.18) put(3, x, y, ramp(warm ? [C.maroon, C.rust, C.ember, C.peach] : [C.indigo, C.teal, C.cyan, C.ice], l * 1.3, x, y)) }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let b = -1; BANDS.forEach(([a, z], i) => { if (x >= a && x < z - 1) b = i })
    if (y >= 1 && y <= 11 && b >= 0) { const c = rgb(fb[y * W + x]); const k = b === current ? 1 : 0.55; setPx(o, x, y, [c[0] * k, c[1] * k, c[2] * k + (k < 1 ? 6 : 0)].map(Math.round) as unknown as RGB) } else setPx(o, x, y, b === current || (current >= 0 && (x === BANDS[current][0] - 1 || x === BANDS[current][1] - 1) && y <= 12) ? rgb(C.cyan) : rgb(C.slate))
  }
  for (let k = 0; k < 28; k++) setPx(o, 2 + Math.round(k * 4), 13, rgb(k === Math.round((knob - 2) / 4) ? C.starYellow : C.haze))
  if (mark) for (let y = 0; y < 13; y++) { if (y > 2 && y < 10) { setPx(o, knob, y, rgb(C.white)); continue } const w = y < 3 ? 2 - y : y - 10; for (let q = -w; q <= w; q++) setPx(o, knob + q, y, rgb(q > 0 ? C.starYellow : C.white)) }
  return o
}
