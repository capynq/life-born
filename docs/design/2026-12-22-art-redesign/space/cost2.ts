import { Framebuffer } from './src/render/framebuffer'
import { drawStar, drawGiant } from './src/render/stars'
import { NewStar } from './nclose'
import { look } from './b1'
import { newGiant, newStar } from './nstar'
import { bakeCloud, drawCloud, supernova, cloudOf } from './ndeath'
import { drawRemnant as _r, drawBurst } from './src/render/effectsPaint'
import { drawRemnant } from './src/render/effectsPaint'
import { CloudLayer } from './src/render/cloudLayer'
import { SelfRigs } from './src/render/closeSelfRigs'
import { drawSelf } from './src/render/closeSelfDraw'
import { focus } from './today'
import { drawSystemBack } from './src/render/planetSystem'
import { systemOfStar } from './src/systems/seed'
import { starLight } from './src/systems/star'
import { bakeBelt, drawNewBelt, drawNewOrbit, drawNewComet } from './nsystem'
import { drawCometHead } from './src/render/cometHead'
const fb = new Framebuffer(480, 300)
const T = (name: string, f: (i: number) => void, n = 400): void => { for (let i = 0; i < n; i++) f(i); const r: number[] = []; for (let k = 0; k < 5; k++) { const t = performance.now(); for (let i = 0; i < n; i++) f(i); r.push((performance.now() - t) / n) } r.sort((a, b) => a - b); console.log(name.padEnd(34), (r[2] * 1000).toFixed(1), 'us') }
const M = [2.5, 4, 6, 10.5, 16.5]
T('star today, full size', (i) => drawStar(fb, 240, 150, 5, M[i % 5], i * 0.1, i), 20000); T('star new, full size', (i) => newStar(fb, 240, 150, 5, M[i % 5], i * 0.1, i), 20000)
T('star today, 1 px', (i) => drawStar(fb, 240, 150, 1, M[i % 5], i * 0.1, i), 20000); T('star new, 1 px', (i) => newStar(fb, 240, 150, 1, M[i % 5], i * 0.1, i), 20000)
T('giant today', (i) => drawGiant(fb, 240, 150, 10, 9, i * 0.1, i & 15), 4000); T('giant new', (i) => newGiant(fb, 240, 150, 10, 9, 0.95, i * 0.1, i & 15), 4000)
const rigs = new SelfRigs()
for (const R of [30, 115, 240]) { T(`close star today R${R}`, (i) => drawSelf(fb, { focus: focus({ mass: 10.5, id: 3, omega: 3.9e-6 }), cx: 240, cy: 150, r: R, realTime: 3 + i * 0.016, rigs, fade: 0, viewLon: 0.6 } as never, null), 60); for (const m of [2.5, 10.5, 60]) { const s = new NewStar(), l = look(m, 2e-6, 3); s.prepare(l); if (R === 30) console.log('  bake', m, s.bakeMs.toFixed(0), 'ms'); T(`close star new M${m} R${R}`, (i) => s.draw(fb, 240, 150, R, l, 0.6 + i * 0.01, 3), 60); console.log('  table', s.tableMs.toFixed(1), 'ms') } }
const cl = new CloudLayer(); cl.ensure(480, 300)
for (const z of [3, 8]) { T(`remnant today zoom ${z}`, (i) => drawRemnant(fb, cl, 1, 2, 7, 240, 150, z, 5), 300); const c = bakeCloud('neutron', 5, 16); T(`remnant new zoom ${z}`, () => drawCloud(fb, 240, 150, 6.3 * z * 0.85, c, 1.2, 0), 300) }

const D = { shape: 'neutron', seed: 5, mass: 16 } as const; cloudOf(D)
for (const z of [1.4, 3, 8]) for (const t of [0.6, 2]) { T(`today burst+remnant+haze z${z} t${t}`, () => { drawRemnant(fb, cl, 1, t, 7, 240, 150, z, 5); if (t < 1.5) drawBurst(fb, { kind: 'burst', born: 0, duration: 1.5, radius: 7, color: 1 } as never, t, 240, 150) }, 200); T(`new whole death z${z} t${t}`, () => supernova(fb, 240, 150, D, t, z), 200) }
for (const R of [62, 115, 240]) { const s = new NewStar(), l = look(10.5, 2e-6, 3); s.prepare(l); T(`zooming NEW R~${R}`, (i) => s.draw(fb, 240, 150, R + (i % 40) * 0.05, l, 0.6, 3), 40); T(`zooming TODAY R~${R}`, (i) => drawSelf(fb, { focus: focus({ mass: 10.5, id: 3, omega: 3.9e-6 }), cx: 240, cy: 150, r: R + (i % 40) * 0.05, realTime: 3, rigs, fade: 0, viewLon: 0.6 } as never, null), 40) }
for (let k = 0; k < 4; k++) { const g = new SelfRigs(), t0 = performance.now(); drawSelf(fb, { focus: focus({ mass: 10.5, id: 900 + k, omega: 3.9e-6 }), cx: 240, cy: 150, r: 115, realTime: 3, rigs: g, fade: 0, viewLon: 0.6 } as never, null); console.log('today first draw of a new star', (performance.now() - t0).toFixed(1), 'ms') }
for (let k = 0; k < 4; k++) { const n = new NewStar(); n.prepare(look(10.5, 2e-6, 900 + k)); console.log('new bake', n.bakeMs.toFixed(0), 'ms') }
