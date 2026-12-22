/* Median time of one draw, today's code against the new, on the same framebuffer (480x300 art px). */
import { Framebuffer } from './src/render/framebuffer'
import { CloudLayer } from './src/render/cloudLayer'
import { C } from './src/render/palette'
import { MapHoles } from './src/render/sceneHoles'
import { drawSelf, prepareSelf, holeStarShare } from './src/render/closeSelfDraw'
import { drawHoleStars } from './src/render/closeHoleStars'
import { SelfRigs } from './src/render/closeSelfRigs'
import { drawPulsar, drawQuietNeutron } from './src/render/stars'
import { renderStar, starLook } from './src/ui/starPortrait'
import { holeLadder } from './src/render/closeHoleLadder'
import { Kind } from './src/sim/bodies'
import { focus } from './today'
import { drawHole } from './nh'
import { drawNeutron } from './nn'
import { HOLES, STARS } from './variants'
void MapHoles
holeLadder.wantAll(); while (holeLadder.pending) holeLadder.pump()
const fb = new Framebuffer(480, 300), cl = new CloudLayer(); cl.ensure(480, 300)
function med(f: (i: number) => void, n = 400): number { for (let i = 0; i < 150; i++) f(i); const t: number[] = []; for (let i = 0; i < n; i++) { fb.clear(C.void); const a = performance.now(); f(i); t.push(performance.now() - a) } t.sort((a, b) => a - b); return Math.round(t[n >> 1] * 1000) }
const today = (kind: 'hole' | 'neutron', r: number, o: object) => { const rigs = new SelfRigs(); return (i: number): void => { const s: any = { focus: focus({ kind, id: 9, mass: 150, ...o }), cx: 240, cy: 150, r, realTime: 3 + i / 60, rigs, fade: 0, viewLon: 0 }; cl.clear(); if (kind === 'hole' && r >= 8) { prepareSelf(s); drawHoleStars(fb, rigs.hole, 9, 240, 150, holeStarShare(s)) } drawSelf(fb, s, cl) } }
const clear = med(() => cl.clear()); console.log('haze clear alone (taken off today close-ups)', clear)
const px = new Uint8ClampedArray(72 * 72 * 4)
for (const v of HOLES) { const t = v.today, row: any = { name: v.key }; for (const r of [2.7, 10, 24]) { row['now' + r] = med(today('hole', r, { lambda: t.lambda, jet: t.jet === 1 })) - clear; row['new' + r] = med((i) => drawHole(fb, 240, 150, v.make(r, i / 60))) } row.cardNow = med(() => renderStar(starLook(Kind.BlackHole, 0, t.mass, 0, t.lambda), px, 72)); const f2 = new Framebuffer(72, 72); row.cardNew = med((i) => { f2.clear(C.void); drawHole(f2, 36, 36, v.make(({ quiet: 11, companion: 4.4, jets: 6, torn: 6 } as any)[v.key] ?? 7, i / 60)) }); console.log(JSON.stringify(row)) }
for (const v of STARS) { const row: any = { name: v.key }; row.mapNow = med((i) => v.pulsar ? drawPulsar(fb, 240, 150, 9, i / 60) : drawQuietNeutron(fb, 240, 150)); row.mapNew = med((i) => drawNeutron(fb, 240, 150, v.make(1, i / 60))); row.closeNow5 = med(today('neutron', 5, { pulsar: v.pulsar, mass: 4.2, omega: 20, periodS: 0.3 })) - clear; row.new5 = med((i) => drawNeutron(fb, 240, 150, v.make(5, i / 60))); row.new14 = med((i) => drawNeutron(fb, 240, 150, v.make(14, i / 60))); row.cardNow = med(() => renderStar(starLook(Kind.NeutronStar, 0, 4.2), px, 72)); { const f2 = new Framebuffer(72, 72); row.cardNew = med((i) => { f2.clear(C.void); drawNeutron(f2, 36, 36, v.make(({ newborn: 4.5, pulsar: 4.5, spunup: 5.5, magnetar: 5, old: 17 } as any)[v.key], i / 60)) }) } console.log(JSON.stringify(row)) }

import { buildLens } from './src/render/closeHoleLens'
import { skyMap } from './nh'
for (const r of [3, 10, 24, 64]) console.log('lens at', r, med(() => { buildLens(r) }, 60), 'us; sky map', med((i) => { skyMap(r, i / 7) }, 60), 'us')
const a0 = performance.now(); const g0 = await import('./nh.before'); void g0; console.log('gas and sky tiles, module load', (performance.now() - a0).toFixed(1), 'ms')
