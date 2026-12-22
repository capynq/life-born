import { crop, finish, type Panel, Framebuffer } from './lib'
import { SceneRenderer } from './src/render/scene'
import { Camera } from './src/render/camera'
import { effectsFor } from './src/render/effects'
import { Kind } from './src/sim/bodies'
import { holeLadder } from './src/render/closeHoleLadder'
export const GW = 480, GH = 300
export interface Body { kind: number; x?: number; y?: number; mass: number; radius?: number; id: number; flags?: number; life?: number; age?: number; feed?: number; jet?: number; rot?: number; rotAge?: number; sys?: boolean; forming?: number; pair?: [number, number, number, number] }
const RF: Record<number, number> = { 1: 1.6, 2: 2.2, 3: 0.8, 4: 1.2, 7: 0.5, 8: 0.3 }
export function viewOf(bs: Body[]): any {
  const f = (g: (b: Body) => number): Float64Array => Float64Array.from(bs, g)
  return { count: bs.length, kind: Uint8Array.from(bs, (b) => b.kind), x: f((b) => b.x ?? 0), y: f((b) => b.y ?? 0), radius: f((b) => b.radius ?? RF[b.kind] * Math.cbrt(b.mass)), mass: f((b) => b.mass), id: f((b) => b.id), flags: Uint8Array.from(bs, (b) => b.flags ?? 0), life: f((b) => b.life ?? 0), age: f((b) => b.age ?? 500), sysId: f((b) => b.sys ? b.id : -1), feed: f((b) => b.feed ?? 0), holeJet: Uint8Array.from(bs, (b) => b.jet ?? 0), rot: f((b) => b.rot ?? 0), rotAge: f((b) => b.rotAge ?? 0), sysForming: f((b) => b.forming ?? 0), pairStage: Uint8Array.from(bs, (b) => b.pair?.[0] ?? 0), pairMassA: f((b) => b.pair?.[1] ?? 0), pairMassB: f((b) => b.pair?.[2] ?? 0), pairSep: f((b) => b.pair?.[3] ?? 0) }
}
export interface SceneOpt { zoom: number; seed?: number; w?: number; h?: number; state?: any; after?: (fb: Framebuffer, scene: SceneRenderer, cam: Camera) => void; clouds?: boolean; events?: any[]; age?: number; x?: number; y?: number; k?: number }
/* One frame of the game at 1440x900 (480x300 art px), cropped about its centre. */
export function shot(bs: Body[] | any, o: SceneOpt): Panel {
  const k = o.k ?? 3
  const scene = new SceneRenderer(GW, GH, o.seed ?? 5)
  if (o.clouds === false) scene.cloudLevel = 'off'
  holeLadder.wantAll(); while (holeLadder.pending) holeLadder.pump()
  const cam = new Camera(); cam.setView(GW, GH); cam.zoom = o.zoom; cam.x = o.x ?? 0; cam.y = o.y ?? 0
  const rt = 7.3 + (o.age ?? 0)
  for (const ev of o.events ?? []) for (const e of effectsFor({ time: 0, id: 5, x: 0, y: 0, mass: 1, remnantId: 0, ejectaMass: 0, ...ev }, 7.3, { fast: false, clouds: o.clouds !== false, holeMass: 100 } as never)) scene.effects.add(e)
  if (o.events) for (let t = 7.3; t < rt; t += 0.05) scene.effects.update(t, t)
  scene.draw(Array.isArray(bs) ? viewOf(bs) : bs, cam, { epoch: 'cosmos', time: 100, realTime: rt, simTime: rt, systemTime: 40, showDarkMatter: false, ...o.state } as never)
  o.after?.(scene.fb, scene, cam)
  const p = finish(scene.fb, k, scene.activeClouds())
  const w = o.w ?? GW, h = o.h ?? GH
  return crop(p, k, (GW - w) >> 1, (GH - h) >> 1, w, h)
}
export { Kind }
