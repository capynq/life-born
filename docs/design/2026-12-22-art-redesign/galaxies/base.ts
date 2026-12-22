import { deserialize } from 'node:v8'
import { readFileSync } from 'node:fs'
import { SceneRenderer } from './src/render/scene'
import { Camera } from './src/render/camera'
import { finish, Sheet, crop, type Panel } from './lib'
import { imagedGalaxies } from './src/render/period'
export type Rec = any
export function load(name: string): Rec {
  const r = deserialize(readFileSync(import.meta.dir + '/rec/' + name + '.v8')) as any
  r.galaxies = r.list; for (const g of r.list) g.members = new Set(g.members)
  return r
}
/* Bodies moved to their nearest image to (x, y), as the page's frame intake does. */
export function imaged(r: Rec, x: number, y: number): any {
  const P = r.period, n = r.count, X = new Float64Array(n), Y = new Float64Array(n)
  for (let i = 0; i < n; i++) { X[i] = r.x[i] - P * Math.round((r.x[i] - x) / P); Y[i] = r.y[i] - P * Math.round((r.y[i] - y) / P) }
  return { ...r, x: X, y: Y }
}
export function find(r: Rec, name: string): any { return r.list.find((g: any) => g.name === name) }
export interface TodayOpt { w: number; h: number; k: number; zoom: number; x: number; y: number; t?: number; scene?: SceneRenderer; hook?: (s: SceneRenderer) => void }
export function today(r: Rec, o: TodayOpt): Panel {
  const scene = o.scene ?? new SceneRenderer(o.w, o.h, r.seed)
  o.hook?.(scene)
  const cam = new Camera(); cam.setView(o.w, o.h); cam.zoom = o.zoom; cam.x = o.x; cam.y = o.y
  const v = imaged(r, o.x, o.y), gs = imagedGalaxies(r.list, o.x, o.y, r.period)
  let clock = 0; scene.borders.clockMs = () => clock
  for (let i = 0; i < 40; i++) { clock += 100; scene.borders.update(v, gs, r.link, clock, null, r.period) }
  scene.draw(v, cam, { epoch: 'cosmos', time: r.time, realTime: o.t ?? 7.3, simTime: o.t ?? 7.3, systemTime: 40, showDarkMatter: false, galaxies: gs, halos: r.halos } as never)
  return finish(scene.fb, o.k, scene.activeClouds())
}
export { Sheet, crop }
