import { panel, build } from './civ'; import { CASES } from './cases'; import { M } from './sheets'; import { Sheet } from './lib'
const h = CASES.half(), b = build(h, true), at: [number, number, number][] = []; for (let i = 0; i < b.v.x.length; i++) if ([3, 7, 8].includes(b.v.kind[i])) { const x = b.cam.worldToScreenX(b.v.x[i]), y = b.cam.worldToScreenY(b.v.y[i]); if (x > 0 && y > 0 && x < 480 && y < 300) at.push([b.v.kind[i], b.v.x[i], b.v.y[i]]) } console.log(at.map((a) => a.map(Math.round).join(',')).join(' | '))
const w = at.find((a) => a[0] === 7)!, base = { ...h, x: w[1], y: w[2], w: 240, h: 160, k: 3 }, s = new Sheet(960, 1440); let i = 0
for (const [neb, z, d] of [[1.5, 2, '-'], [6, 2, '-'], [6, 4, '-'], [6, 2, 'A']] as const) { const o = { ...base, zoom: z, neb }, p: any = panel(o, d === '-' ? {} : M.A(o), 1); s.put(p, (i % 2) * 720, (i >> 1) * 480); i++ }
await s.save('out/neb.png')
