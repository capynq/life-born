/* today's art, painted from the frozen tree's own tables and functions */
import { CIV_ICONS } from '../../fastage/tree/src/ui/civIcons'
import { CARD_ICONS } from '../../fastage/tree/src/ui/cardIcons'
import { ERA_ICONS } from '../../fastage/tree/src/ui/worldIcons'
import { hash32 } from '../../fastage/tree/src/sim/rng'
import { CIV_INK_HEX, fillInk, INK_BASE } from '../../fastage/tree/src/render/civInk'
export { CIV_ICONS, CARD_ICONS, ERA_ICONS, hash32 }
export type RGB = readonly [number, number, number]
export interface Pic { w: number; h: number; d: Uint8ClampedArray }
export const hx = (s: string): RGB => { const n = parseInt(s.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255] }
export const pic = (w: number, h = w): Pic => ({ w, h, d: new Uint8ClampedArray(w * h * 4) })
export const setPx = (p: Pic, x: number, y: number, c: RGB, a = 1): void => { if (x < 0 || y < 0 || x >= p.w || y >= p.h) return; const o = (y * p.w + x) * 4; p.d[o] = c[0]; p.d[o + 1] = c[1]; p.d[o + 2] = c[2]; p.d[o + 3] = Math.round(a * 255) }
export const PAL: Record<string, string> = { y: '#ffd27a', o: '#ff9f43', r: '#e0553e', R: '#9c3328', b: '#6b4a2e', B: '#3d2a1c', w: '#e8e2cf', W: '#9a958a', g: '#6fbf5a', G: '#3f7d3a', l: '#a7e36b', c: '#9fe0e6', C: '#4f8fa3', u: '#6aa8ff', U: '#2f5ea8', n: '#1a2a52', k: '#7a8496', K: '#454d5e', p: '#d88cff', P: '#8a4fb8', s: '#f2f6ff', m: '#ff7a6b', t: '#d9c38f' }
export const rows = (r: readonly string[], pal: Record<string, string> = PAL): Pic => { const p = pic(r[0].length, r.length); r.forEach((s, y) => [...s].forEach((ch, x) => { if (pal[ch]) setPx(p, x, y, hx(pal[ch])) })); return p }
export const glyph = (r: readonly string[], c: string): Pic => rows(r, { '#': c })
export const HUE = Array.from({ length: 8 }, (_, k) => CIV_INK_HEX[fillInk(k) - INK_BASE])
export const mix = (hex: string, to: number, t: number): RGB => hx(hex).map((v) => Math.round(v + (to - v) * t)) as unknown as RGB
const SHIELD = ['HHHHHHH', 'H.....H', 'H.....H', 'H.....H', 'H.....H', 'H.....H', '.H...H.', '..HHH..']
export const tex = (p: number, x: number, y: number): boolean => p === 1 ? y % 2 === 1 : p === 2 ? x % 2 === 1 : p === 3 ? x % 2 === 1 && y % 2 === 1 : false
export const bitsOf = (seed: number, civ: number): number => hash32(hash32(seed, 0x656d626c), civ)
export function emblemSmall(seed: number, civ: number, hue: string, pt: number): Pic {
  const p = pic(7, 8), bits = bitsOf(seed, civ)
  for (let y = 0; y < 8; y++) for (let x = 0; x < 7; x++) if (SHIELD[y][x] === 'H') setPx(p, x, y, hx(hue)); else if ((y < 6 && x > 0 && x < 6) || (y === 6 && x > 1 && x < 5)) setPx(p, x, y, tex(pt, x, y) ? mix(hue, 0, 0.38) : mix(hue, 0, 0.72))
  for (let y = 0; y < 4; y++) for (let x = 0; x < 3; x++) if ((bits >>> (y * 3 + x)) & 1) { setPx(p, 1 + x, 1 + y, mix(hue, 255, 0.45)); setPx(p, 5 - x, 1 + y, mix(hue, 255, 0.45)) }
  return p
}
export const LH = [7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 6.5, 6, 5, 4, 3, 2]
const inL = (x: number, y: number): boolean => y >= 0 && y < 16 && Math.abs(x + 0.5 - 7) < LH[y]
export function emblemLarge(seed: number, civ: number, hue: string, pt: number): Pic {
  const p = pic(14, 16), bits = bitsOf(seed, civ)
  for (let y = 0; y < 16; y++) for (let x = 0; x < 14; x++) { if (!inL(x, y)) continue; const rim = !inL(x - 1, y) || !inL(x + 1, y) || !inL(x, y - 1) || !inL(x, y + 1); setPx(p, x, y, rim ? (y === 0 || (x < 7 && y < 10) ? mix(hue, 255, 0.3) : hx(hue)) : tex(pt, x >> 1, y >> 1) ? mix(hue, 0, 0.38) : mix(hue, 0, 0.72)) }
  for (let y = 0; y < 4; y++) for (let x = 0; x < 3; x++) if ((bits >>> (y * 3 + x)) & 1) for (const cx of [2 + 2 * x, 10 - 2 * x]) { for (let a = 0; a < 4; a++) setPx(p, cx + (a & 1), 2 + 2 * y + (a >> 1), mix(hue, 255, 0.45)); setPx(p, cx, 2 + 2 * y, mix(hue, 255, 0.75)) }
  return p
}
