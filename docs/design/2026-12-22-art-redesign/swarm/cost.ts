import { Framebuffer } from '/Users/capynq/github/life-born/src/render/framebuffer'
import { drawSwarmShell } from '/Users/capynq/github/life-born/src/render/swarmShell'
import { drawDarkSphere } from '/Users/capynq/github/life-born/src/render/swarmDisc'
import { drawSwarm, bakeMs, type Kind } from './swarm'
const fb = new Framebuffer(480, 300)
const time = (f: (i: number) => void, n = 300): string => { for (let i = 0; i < n; i++) f(i); const t = performance.now(); for (let i = 0; i < n; i++) f(i); return ((performance.now() - t) / n).toFixed(3) }
console.log('bake ms (two tables, once)', bakeMs.toFixed(0))
console.log('today shell r=105', time((i) => { drawSwarmShell(fb, 240, 150, 105, { swarm: 1, hue: 3, seed: 7, spin: i }, 1) }), 'dark sphere r=115', time((i) => { drawDarkSphere(fb, 240, 150, 115, { swarm: 1, seed: 7, spin: i }) }))
for (const kind of ['plates', 'rings', 'petals'] as Kind[]) for (const swarm of [0.4, 1])
  console.log(kind, swarm, ...[7.6, 26, 122, 138, 400].map((R) => `R=${R}: ${time((i) => { drawSwarm(fb, 240, 150, R, R * 0.44, { kind, swarm, hue: 5, seed: 7, spin: i * 0.01, tone: 0.58 }, null) }, R > 100 ? 80 : 400)}ms`))
