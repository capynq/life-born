import { loadView, Framebuffer, type SaveView, type Panel } from './lib'
import { shot } from './game'
import { blit, dwarfStamp, glow, newGiant, newStar, neutronStamp, pairStamp, rogueStamp, sizeOf, youngStamp } from './nstar'
import { pairAt, pairPhase } from './src/systems/pairDisplay'
import { PAIR_STAGE_CODE } from './src/systems/binary'
import { rotationNow } from './src/systems/spin'
import { starSurfaceLook } from './src/render/closeStarLook'
import { starTone } from './src/render/stars'
import { C } from './src/render/palette'
import { systemOfStar } from './src/systems'
export async function withPairs(name: string): Promise<SaveView & Record<string, any>> {
  const v: any = await loadView(name); const m = new Map<number, any>(v.raw.snapshot.components.binary)
  v.pairStage = new Uint8Array(v.count); v.pairMassA = new Float64Array(v.count); v.pairMassB = new Float64Array(v.count); v.pairSep = new Float64Array(v.count)
  for (let i = 0; i < v.count; i++) { const p = m.get(v.id[i]); if (p) { v.pairStage[i] = (PAIR_STAGE_CODE as any)[p.stage]; v.pairMassA[i] = p.mA; v.pairMassB[i] = p.mB; v.pairSep[i] = p.a } }
  return v
}
const T = [C.starDeepRed, C.starRed, C.starOrange, C.starYellow, C.starPale, C.starWhiteBlue, C.starBlue]
export function drawNewBodies(fb: Framebuffer, v: any, zoom: number, x0: number, y0: number, t = 7.3): void {
  for (let i = 0; i < v.count; i++) {
    const kind = v.kind[i]; if (kind === 0 || kind === 3 || kind === 5 || kind === 9) continue
    const sx = (v.x[i] - x0) * zoom + fb.width / 2, sy = (v.y[i] - y0) * zoom + fb.height / 2
    if (sx < -40 || sy < -40 || sx > fb.width + 40 || sy > fb.height + 40) continue
    const id = v.id[i], m = v.mass[i], px = Math.max(1, v.radius[i] * zoom)
    if (kind === 2) {
      if (v.flags[i] & 2) { newGiant(fb, sx, sy, px, m, v.life[i], t, id); continue }
      const pair = pairAt(v.seed, v, i, id)
      const r = rotationNow(2, m, v.age[i], v.life[i], v.rot[i], v.rotAge[i])
      if (pair !== null && px >= 5 && pair.stage !== 'single') {
        const wd = pair.stage === 'wdStar' || pair.stage === 'accreting'
        const a = wd ? pair.mB : pair.mA, b = wd ? 1 : pair.mB
        glow(fb, sx, sy, 4 + 3 * sizeOf(a), T[Math.round(starTone(a) * 6)], 0.3 + 0.4 * Math.log10(1 + a))
        blit(fb, sx, sy, pairStamp(a, b, ((pairPhase(pair, 40) % 6.283) + 6.283) % 6.283, pair.regime === 'wide'))
      } else if (v.age[i] <= 5 && px >= 5) { glow(fb, sx, sy, 16, C.ember, 0.8); blit(fb, sx, sy, youngStamp(m, id)) }
      else newStar(fb, sx, sy, px, m, t, id, starSurfaceLook({ id, mass: m, giant: false, omega: r.omega }).spotCover)
    } else if (kind === 7) { if (zoom >= 0.6) blit(fb, sx, sy, dwarfStamp(v.age[i])); else fb.set(Math.round(sx), Math.round(sy), C.ice); glow(fb, sx, sy, 3, C.starBlue, 0.35) }
    else if (kind === 8) blit(fb, sx, sy, neutronStamp(rotationNow(8, m, v.age[i], 0, v.rot[i], v.rotAge[i]).pulsar, 0.8))
    else if (kind === 1 && v.flags[i] & 4 && zoom < 0.8) fb.set(Math.round(sx), Math.round(sy), C.steel)
    else if (kind === 1 && v.flags[i] & 4) blit(fb, sx, sy, rogueStamp((['rock', 'ice', 'gas', 'ice'] as const)[id % 4]))
  }
}
const keep = (v: any, f: (i: number) => boolean): any => { const idx: number[] = []; for (let i = 0; i < v.count; i++) if (f(i)) idx.push(i); const o: any = { count: idx.length }; for (const k of Object.keys(v)) if (ArrayBuffer.isView(v[k])) o[k] = Float64Array.from(idx, (i) => (v[k] as any)[i]); return o }
export function mapToday(v: any, o: any): Panel { return shot(v, { seed: v.seed, ...o }) }
export function mapNew(v: any, o: any): Panel { return shot(keep(v, (i) => ![1, 2, 7, 8].includes(v.kind[i])), { seed: v.seed, ...o, after: (fb: any) => drawNewBodies(fb, v, o.zoom, o.x, o.y) }) }
if (import.meta.main) {
  const { Sheet } = await import('./lib'); const v = await withPairs('settled-war'); const s = new Sheet(1830)
  const o = { zoom: 1.4, x: 15260, y: 8478, w: 360, h: 200 }
  s.put(mapToday(v, o), 0, 0); s.put(mapNew(v, o), 0, 606); s.put(mapNew(v, { ...o, zoom: 0.35, x: 15187 }), 0, 1212); await s.save('t-map.png')
}
