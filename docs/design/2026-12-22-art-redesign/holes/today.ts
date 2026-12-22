import { Framebuffer, CloudLayer, finish, C, loadView, type Panel, type SaveView } from './lib'
import { SceneRenderer } from './src/render/scene'
import { Camera } from './src/render/camera'
import { Starfield } from './src/render/background'
import { drawGiant, drawPulsar, drawQuietNeutron, drawStar, drawWhiteDwarf } from './src/render/stars'
import { drawSelf } from './src/render/closeSelfDraw'
import { SelfRigs } from './src/render/closeSelfRigs'
import type { SelfFocus, SelfScene } from './src/render/closeSelfTypes'
import { CloseHole } from './src/render/closeHole'
import { holeLadder } from './src/render/closeHoleLadder'
export const SEED = 5
export type Draw = (fb: Framebuffer, clouds: CloudLayer | null) => void
/* A bare sky panel with the game's own starfield, then `d`. */
export function sky(w: number, h: number, k: number, d: Draw, o: { clouds?: boolean; seed?: number; zoom?: number } = {}): Panel {
  const fb = new Framebuffer(w, h)
  fb.clear(C.void)
  const cam = new Camera(); cam.setView(w, h); cam.zoom = o.zoom ?? 13; cam.x = 100 * (o.seed ?? 0)
  new Starfield(SEED + (o.seed ?? 0)).draw(fb, cam, 3)
  let cl: CloudLayer | null = null
  if (o.clouds) { cl = new CloudLayer(); cl.ensure(w, h); cl.clear() }
  d(fb, cl)
  cl?.finish()
  return finish(fb, k, cl)
}
export function mapPanel(v: SaveView, w: number, h: number, k: number, zoom: number, x: number, y: number, o: Record<string, unknown> = {}): Panel {
  const scene = new SceneRenderer(w, h, v.seed)
  const cam = new Camera(); cam.setView(w, h); cam.zoom = zoom; cam.x = x; cam.y = y
  scene.draw(v as never, cam, { epoch: 'cosmos', time: v.time, realTime: 7.3, systemTime: 40, showDarkMatter: false, ...o } as never)
  return { rgba: finish(scene.fb, k, scene.activeClouds()).rgba, w: w * k, h: h * k }
}
export const focus = (f: Partial<SelfFocus>): SelfFocus => ({ kind: 'star', id: 77, mass: 12, age: 100, giant: false, protostar: false, omega: 3e-6, periodS: 2e6, pulsar: false, beam: 1, lambda: 0, jet: false, wind: false, axis: -0.9, disc: null, companion: null, rogue: null, ...f })
export function selfPanel(f: Partial<SelfFocus>, size: number, k: number, r: number, phaseT = 0): Panel {
  const rigs = new SelfRigs()
  holeLadder.wantAll(); while (holeLadder.pending) holeLadder.pump()
  return sky(size, size, k, (fb, cl) => {
    const s: SelfScene = { focus: focus(f), cx: size / 2, cy: size / 2, r, realTime: 3 + phaseT, rigs, fade: 0, viewLon: 0.6 }
    if (f.kind === 'hole') rigs.hole.view({ cx: s.cx, cy: s.cy, shadowPx: r })
    drawSelf(fb, s, cl)
  }, { clouds: true, zoom: 9000 })
}
export { drawStar, drawGiant, drawWhiteDwarf, drawPulsar, drawQuietNeutron, CloseHole }
