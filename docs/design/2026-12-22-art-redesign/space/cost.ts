import { Framebuffer } from './src/render/framebuffer'
import { drawStar, drawGiant } from './src/render/stars'
import { NewStar } from './nclose'
import { look } from './b1'
import { newGiant, newStar } from './nstar'
import { bakeCloud, drawCloud } from './ndeath'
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
for (const s of ['neutron', 'hole', 'ia', 'ring', 'hourglass'] as const) { const r = [1, 2, 3, 4, 5].map((k) => bakeCloud(s, k, 16).ms).sort((a, b) => a - b); console.log('bake cloud', s, r[2].toFixed(1), 'ms') }
const sp = systemOfStar(5, 23807), L = starLight(10.5); const bs = sp.belts.map((b, i) => bakeBelt(i, b))
T('system back today', () => drawSystemBack(fb, 240, 150, 110, sp, L, 1), 500); T('orbits + belts new', (i) => { for (const p of sp.planets) drawNewOrbit(fb, 240, 150, 110, p, i); bs.forEach((b, k) => drawNewBelt(fb, 240, 150, 110, b, sp.belts[k].kind === 'kuiper', i)) }, 300)
T('comet head today', () => drawCometHead(fb, 240, 150, 3, 0.8, 1, 0, 1), 4000); T('comet new', () => drawNewComet(fb, 240, 150, 3, 0.9, 1, 0), 2000)
console.log('planets', sp.planets.length, 'rocks', bs.map((b) => b.length))
