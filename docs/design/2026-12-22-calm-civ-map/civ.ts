/* The page's civ layer, headless, over a recorded frame. */
import { CivLayer } from './src/app/civLayer'
import { CivBook } from './src/app/civBook'
import { Camera } from './src/render/camera'
import { zoomBands } from './src/app/zoomLadder'
import { farZoomOf } from './src/render/sceneMath'
import { imagedGalaxies } from './src/render/period'
import { SceneRenderer } from './src/render/scene'
import { swarmBasePx, swarmRadiusPx, holdsSwarm } from './src/render/swarmSize'
import { pairAt } from './src/systems/pairDisplay'
import { imaged, load } from './base'
import { finish, type Panel } from './lib'
import { NEB, slim } from './dirs'
import { CIV_VIEW_DIM } from './src/render/civView'
import type { CivScene } from './src/render/territoryScene'
export interface V { rec: string; x: number; y: number; zoom: number; w: number; h: number; k: number; sel?: number; t?: number; neb?: number }
const recs = new Map<string, any>()
export function get(n: string): any { let r = recs.get(n); if (!r) { r = load(n); recs.set(n, r) } return r }
export function galaxy(n: string, name: string): any { const g = get(n).list.find((q: any) => q.name === name); if (!g) throw new Error(name); return g }
export interface Built { layer: CivLayer; scene: CivScene | null; cam: Camera; v: any; gs: any[]; far: number; system: number; input: any }
export function build(o: V, civView: boolean, layer = new CivLayer()): Built {
  const r = get(o.rec), cam = new Camera(); cam.setView(o.w, o.h); cam.zoom = o.zoom; cam.x = o.x; cam.y = o.y
  const v = imaged(r, o.x, o.y); v.id = r.id; const gs = imagedGalaxies(r.list, o.x, o.y, r.period)
  const b = zoomBands(o.zoom, farZoomOf(gs)), at = o.t ?? 7.3
  layer.observe(r, at); layer.swarms.sync({ rows: r.civSwarms })
  const plateAt = (i: number): number => { if (!holdsSwarm(r.kind[i])) return 0; const pair = pairAt(r.seed, r, i, r.id[i]); return swarmRadiusPx({ radius: r.radius[i], base: swarmBasePx(r.kind[i], r.flags[i], pair), spec: null, pair }, o.zoom, b.system) }
  const input = { view: v, camera: cam, at, far: b.far, system: b.system, selected: o.sel ?? -1, civView, plateAt }
  let scene = layer.scene(input as never)
  return { layer, scene, cam, v, gs, far: b.far, system: b.system, input }
}
export interface Hooks { under?: (s: SceneRenderer, b: Built) => void; over?: (s: SceneRenderer, b: Built) => void; dim?: number }
export function draw(o: V, civView: boolean, hooks?: Hooks, layer?: CivLayer): Panel & { s: SceneRenderer; b: Built } {
  const r = get(o.rec), b = build(o, civView, layer), s = new SceneRenderer(o.w, o.h, r.seed)
  if (hooks) { (s.territory as any).fill = () => hooks.under?.(s, b); (s.territory as any).over = () => hooks.over?.(s, b) }
  let clock = 0; s.borders.clockMs = () => clock
  for (let i = 0; i < 40; i++) { clock += 100; s.borders.update(b.v, b.gs, r.link, clock, null, r.period) }
  const st = { epoch: 'cosmos', time: r.time, realTime: o.t ?? 7.3, simTime: o.t ?? 7.3, systemTime: 40, showDarkMatter: false, galaxies: b.gs, halos: r.halos, civ: b.scene ?? undefined } as never
  nebulae(s, b, o)
  for (let i = 0; i < 60; i++) s.draw(b.v, b.cam, st)
  return Object.assign(finish(s.fb, o.k, s.activeClouds(), civView ? CIV_VIEW_DIM : 1), { s, b })
}
void CivBook
function watchNebulae(s: SceneRenderer): void {
  const N = new Int16Array(s.fb.pixels.length), e = s.effects as any, clear = s.fb.clear.bind(s.fb); NEB.set(s.fb, N); (s.fb as any).clear = (c: number) => { N.fill(-1); clear(c) }
  const h = s.holes as any, fl = h.flush.bind(h); h.flush = (...a: unknown[]) => { const was = s.fb.pixels.slice(); const out = fl(...a), P = s.fb.pixels; for (let i = 0; i < P.length; i++) if (P[i] !== was[i]) N[i] = P[i]; return out }
  for (const f of ['drawUnder', 'draw']) { const g = e[f].bind(e); e[f] = (...a: unknown[]) => { const was = s.fb.pixels.slice(); g(...a); const P = s.fb.pixels; for (let i = 0; i < P.length; i++) if (P[i] !== was[i]) N[i] = P[i] } }
}
export function panel(o: V, hooks: Hooks | null, cloud = 0.6, layer?: CivLayer): Panel & { s: SceneRenderer; b: Built } {
  if (hooks === null) return draw(o, true, undefined, layer)
  const r = get(o.rec), b = build(o, true, layer), s = new SceneRenderer(o.w, o.h, r.seed)
  ;(s.territory as any).fill = () => hooks.under?.(s, b); (s.territory as any).over = () => hooks.over?.(s, b)
  let clock = 0; s.borders.clockMs = () => clock
  for (let i = 0; i < 40; i++) { clock += 100; s.borders.update(b.v, b.gs, r.link, clock, null, r.period) }
  watchNebulae(s)
  const f = slim(o.zoom), rad = Float64Array.from(b.v.radius as Float32Array); for (let i = 0; i < r.count; i++) if (r.kind[i] === 2 || r.kind[i] === 1) rad[i] *= f; b.v.radius = rad
  const civ = b.scene === null ? undefined : { ...b.scene, view: false }
  const st = { epoch: 'cosmos', time: r.time, realTime: o.t ?? 7.3, simTime: o.t ?? 7.3, systemTime: 40, showDarkMatter: false, galaxies: b.gs, halos: r.halos, civ } as never
  nebulae(s, b, o)
  for (let i = 0; i < 60; i++) s.draw(b.v, b.cam, st)
  return Object.assign(finish(s.fb, o.k, s.activeClouds(), 1, cloud), { s, b })
}
import { scene as compScene, pxOf, shareOf as compShare, setSW } from './comp'
import { looksOf } from './look'
import { PAINT } from './painters'
import { nearImage } from './src/render/period'
/* The same view over the redrawn galaxies (painted forms, new stars). */
export function painted(o: V, mk: ((o: V, opt: any) => Hooks) | null, opt: any = {}, cloud = 0.6, layer?: CivLayer): Panel {
  const r = get(o.rec), looks = looksOf(r)
  const shareAt = (x: number, y: number): number => { let sh = 0; for (const L of looks) { const cx = o.w / 2 + (nearImage(L.cx, o.x, r.period) - o.x) * o.zoom, cy = o.h / 2 + (nearImage(L.cy, o.y, r.period) - o.y) * o.zoom, R = pxOf(L, o.zoom); if (Math.hypot(x - cx, y - cy) < 1.25 * R) sh = Math.max(sh, compShare(R)) } return sh }
  if (mk === null) return compScene(r, { w: o.w, h: o.h, k: o.k, zoom: o.zoom, x: o.x, y: o.y, t: 0 }, PAINT.A)
  const b = build(o, true, layer), hooks = mk(o, { ...opt, shareOf: shareAt }); setSW(new Set(b.layer.swarms.byHost.keys()))
  return compScene(r, { w: o.w, h: o.h, k: o.k, zoom: o.zoom, x: o.x, y: o.y, t: 0, prep: () => ({ civ: { ...b.scene!, view: false }, hooks, b, slim: slim(o.zoom), cloud }) }, PAINT.A)
}

/* Deaths of a few of the view's own remnants, `neb` seconds old, so the lingering clouds can be seen under the map. */
export function nebulae(s: SceneRenderer, b: Built, o: V): void { if (o.neb === undefined) return; let n = 0; for (let i = 0; i < b.v.x.length && n < 7; i++) { const k = b.v.kind[i]; if (k !== 3 && k !== 7 && k !== 8) continue; const x = b.cam.worldToScreenX(b.v.x[i]), y = b.cam.worldToScreenY(b.v.y[i]); if (x < 40 || y < 30 || x > o.w - 40 || y > o.h - 30) continue; n++; for (const e of effectsFor({ type: 'starDied', x: b.v.x[i], y: b.v.y[i], remnantId: b.v.id[i], end: k === 7 ? 'whiteDwarf' : k === 8 ? 'neutronStar' : 'blackHole', mass: k === 7 ? 3 : 14, time: 0, id: b.v.id[i] } as never, (o.t ?? 7.3) - o.neb)) s.effects.add(e) } console.log('nebulae', n) }
import { effectsFor } from './src/render/effectsSpawn'
