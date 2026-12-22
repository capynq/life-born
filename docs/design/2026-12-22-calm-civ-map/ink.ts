import { PALETTE_RGB, PALETTE_SIZE, C } from './src/render/palette'
import { edgeInk, fillInk, lineInk, MAP_INK, routeInk, shadeInk, tintInk, washInk } from './src/render/civInk'
/* A people's inks: its hue, and its tone (HueBook's pattern) for a second people of that hue: plain, pale, deep. */
export const inks = (hue: number, tone: number) => ({
  wash: washInk(hue), tint: tintInk(hue), shade: shadeInk(hue), line: lineInk(hue),
  body: tone === 1 ? edgeInk(hue) : tone === 2 ? shadeInk(hue) : tone === 3 ? lineInk(hue) : fillInk(hue),
  /* The ground, coast, inner rim, halo disc and halo ring of each tone: dark glass, light glass, dark glass in a frame, and pale glass. */
  ground: tone === 1 ? tintInk(hue) : tone === 3 ? shadeInk(hue) : washInk(hue), coast: tone === 0 || tone === 2 ? shadeInk(hue) : lineInk(hue), rim: tone === 2 ? shadeInk(hue) : -1,
  disc: tone === 1 ? shadeInk(hue) : tone === 2 ? washInk(hue) : tone === 3 ? lineInk(hue) : tintInk(hue), ring: tone === 1 ? tintInk(hue) : tone === 2 ? lineInk(hue) : tone === 3 ? washInk(hue) : shadeInk(hue),
  route: routeInk(hue), pale: edgeInk(hue), fill: fillInk(hue),
})
export const dimTo = (d: number): Uint8Array => { const t = new Uint8Array(256); for (let i = 0; i < 256; i++) t[i] = i; for (let i = 0; i < PALETTE_SIZE; i++) { let best = 0, bd = 1e9; for (let j = 0; j < PALETTE_SIZE; j++) { let q = 0; for (let k = 0; k < 3; k++) q += (PALETTE_RGB[j * 3 + k] - PALETTE_RGB[i * 3 + k] * d) ** 2; if (q < bd) { bd = q; best = j } } t[i] = best } return t }
/* Moonlight: the art keeps its shapes and gives up its colour, so the only colour on the map is a people's. */
export const nightOf = (k: number): Uint8Array => { const t = new Uint8Array(256), R = [C.void, C.abyss, C.deep, C.navy, C.slate, C.steel, C.haze], L = R.map((c) => lum(c)); for (let i = 0; i < 256; i++) t[i] = i; for (let i = 0; i < PALETTE_SIZE; i++) { const v = lum(i) * k; let best = 0; for (let j = 0; j < R.length; j++) if (Math.abs(L[j] - v) < Math.abs(L[best] - v)) best = j; t[i] = R[best] } return t }
const lum = (c: number): number => 0.3 * PALETTE_RGB[c * 3] + 0.55 * PALETTE_RGB[c * 3 + 1] + 0.15 * PALETTE_RGB[c * 3 + 2]
/* Coloured glass: the art under a wash shows through it, its light in the people's own inks. */
const LUM = Float32Array.from({ length: 256 }, (_, i) => (i * 3 < PALETTE_RGB.length ? lum(i) : 0))
export const glass = (under: number, i: { ground: number; wash: number; tint: number; shade: number; line: number }): number => { const v = LUM[under], up = v < 40 ? 0 : v < 100 ? 1 : v < 175 ? 2 : 3, L = [i.wash, i.tint, i.shade, i.line]; return L[Math.min(3, L.indexOf(i.ground) + up)] }
export { C, MAP_INK }
