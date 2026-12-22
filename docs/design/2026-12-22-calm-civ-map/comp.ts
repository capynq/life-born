import { Framebuffer } from './src/render/framebuffer'
import { CloudLayer } from './src/render/cloudLayer'
import { Kind } from './src/sim/bodies'
import { hash32 } from './src/sim/rng'
import { C } from './src/render/palette'
import { bayer } from './src/render/dither'
import { finish, type Panel } from './lib'
import { imaged } from './base'
import { looksOf, sm, type Look } from './look'
import { SceneRenderer } from './src/render/scene'
import { Camera } from './src/render/camera'
import { blit, dwarfStamp, neutronStamp, newGiant, newStar, sizeOf } from './space/nstar'
import { nearImage } from './src/render/period'
import type { Place } from './paintA'
/* The radius on screen: the halo's, but never under a small mark whose size still tells mass. */
export const pxOf = (L: Look, zoom: number, gap = 1e9): number => { const f = Math.min(gap * zoom * 0.5, 4.5 + 4.5 * sm(150, 800, L.mass) + 5 * sm(700, 5500, L.mass)); return Math.pow((L.R * zoom) ** 2.4 + f ** 2.4, 1 / 2.4) }
/* Paint share: whole up to a third of the screen, gone when stars are discs. */
export const shareOf = (R: number): number => 1 - sm(0, 1, Math.log((2 * R) / 110) / Math.log(330 / 110))
export let SW: Set<number> = new Set(); export const setSW = (x: Set<number>): void => { SW = x }
const cvSlim = { v: 1 }
export interface Painter { under?: (fb: Framebuffer, cl: CloudLayer, L: Look, p: Place) => void; draw: (fb: Framebuffer, cl: CloudLayer, L: Look, p: Place, r: any) => void }
export interface NewOpt { w: number; h: number; k: number; zoom: number; x: number; y: number; t?: number; stars?: boolean; only?: boolean; prep?: (s: SceneRenderer) => { civ: any; hooks: any; b: any; slim: number; cloud: number } | null }
export function scene(r: any, o: NewOpt, P: Painter): Panel {
  const s = new SceneRenderer(o.w, o.h, r.seed), cam = new Camera(); cam.setView(o.w, o.h); cam.zoom = o.zoom; cam.x = o.x; cam.y = o.y
  const v = imaged(r, o.x, o.y), keep: number[] = []; for (let i = 0; i < r.count; i++) if ((o.prep && SW.has(v.id[i])) || ![Kind.Star, Kind.WhiteDwarf, Kind.NeutronStar, Kind.Planet].includes(v.kind[i]) && !(v.kind[i] === Kind.BlackHole && o.zoom < 0.3)) keep.push(i)
  const bg: any = { ...v, count: keep.length }; for (const k of Object.keys(v)) if (ArrayBuffer.isView(v[k]) && (v[k] as any).length >= r.count) bg[k] = Float64Array.from(keep, (i) => (v[k] as any)[i])
  const orig = s.forms.draw.bind(s.forms); void orig
  const all = looksOf(r), gapOf = (L: Look): number => { let g = 1e9; for (const q of all) if (q !== L) g = Math.min(g, Math.hypot(nearImage(q.cx, L.cx, r.period) - L.cx, nearImage(q.cy, L.cy, r.period) - L.cy) * Math.min(1.5, 2 * Math.sqrt(L.mass) / (Math.sqrt(L.mass) + Math.sqrt(q.mass)))); return g }
  const t = o.t ?? 0, places: { L: Look; p: Place; X: number; Y: number }[] = []
  for (const L of all) { const X = nearImage(L.cx, o.x, r.period), Y = nearImage(L.cy, o.y, r.period), R = pxOf(L, o.zoom, gapOf(L)), al = shareOf(R); places.push({ L, X, Y, p: { cx: cam.worldToScreenX(X), cy: cam.worldToScreenY(Y), Rpx: R, turn: L.hand * L.omega * t, alpha: al } }) }
  /* the painter runs where today's forms run: after the dust, before the bodies */
  ;(s.forms as any).draw = (fb: Framebuffer, _c: unknown, _p: number, _h: number, cl: CloudLayer) => {
    const vis = places.filter((q) => q.p.cx > -2 * q.p.Rpx && q.p.cy > -2 * q.p.Rpx && q.p.cx < o.w + 2 * q.p.Rpx && q.p.cy < o.h + 2 * q.p.Rpx && q.p.alpha > 0.01)
    for (const q of vis) P.under?.(fb, cl, q.L, q.p)
    for (const q of [...vis].sort((a, b) => a.L.mass - b.L.mass)) P.draw(fb, cl, q.L, q.p, r)
  }
  const bodies = (fb: Framebuffer): void => { if (o.only) return
    for (let i = 0; i < r.count; i++) {
      const kind = v.kind[i]; if (kind !== Kind.Star && kind !== Kind.WhiteDwarf && kind !== Kind.NeutronStar) continue
      const sx = cam.worldToScreenX(v.x[i]), sy = cam.worldToScreenY(v.y[i]); if (sx < -20 || sy < -20 || sx > o.w + 20 || sy > o.h + 20) continue
      /* a star inside a painted galaxy yields by its share of the paint */
      let share = 0; for (const q of places) { const d = Math.hypot(sx - q.p.cx, sy - q.p.cy) / q.p.Rpx; if (d < 1.25 && q.p.alpha > share) share = q.p.alpha }
      if (o.prep && SW.has(v.id[i])) continue
      const m = v.mass[i], px = Math.max(1, v.radius[i] * o.zoom * (cvSlim.v)), h = hash32(v.id[i], 0x51e1d) / 4294967296, giant = (v.flags[i] & 2) !== 0
      if (kind !== Kind.Star) { if (share > h) continue; if (o.zoom >= 0.12) blit(fb, sx, sy, kind === Kind.WhiteDwarf ? dwarfStamp(v.age[i]) : neutronStamp(false, 0)); else fb.set(sx, sy, C.steel); continue }
      if (share > h) { if (giant || m >= 40) { fb.set(sx, sy, giant ? C.starOrange : C.starWhiteBlue); fb.emit(sx, sy, giant ? C.starOrange : C.starBlue, 0.5) } continue }
      if (giant) { if (o.zoom < 0.15) { fb.set(sx, sy, C.starOrange); fb.set(sx + 1, sy, C.starRed); fb.set(sx, sy + 1, C.starRed); fb.set(sx + 1, sy + 1, C.starDeepRed) } else newGiant(fb, sx, sy, px, m, v.life[i], 7.3, v.id[i]); continue }
      if (px < 1.5) { const T = m < 5 ? C.starRed : m < 9 ? C.starOrange : m < 18 ? C.starYellow : C.starWhiteBlue; fb.set(sx, sy, o.zoom < 0.04 && m < 14 ? C.rust : T); fb.emit(sx, sy, T, 1.6 * sm(0.03, 0.25, o.zoom)) } else newStar(fb, sx, sy, px, m, 7.3 + t, v.id[i], 0)
    } }
  cvSlim.v = 1; const holesAdd = s.holes.flush.bind(s.holes); (s.holes as any).flush = (...a: any[]) => { bodies(s.fb); return (holesAdd as any)(...a) }
  const cv = o.prep?.(s) ?? null
  if (cv) { (s.territory as any).fill = () => cv.hooks.under?.(s, cv.b); (s.territory as any).over = () => cv.hooks.over?.(s, cv.b) }
  cvSlim.v = cv?.slim ?? 1
  s.draw(bg, cam, { civ: cv?.civ, epoch: 'cosmos', time: r.time, realTime: 7.3, simTime: 7.3, systemTime: 40, showDarkMatter: false, galaxies: [], halos: r.halos } as never)
  void sizeOf; void bayer
  return finish(s.fb, o.k, s.activeClouds(), 1, cv?.cloud ?? 1)
}
