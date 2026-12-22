/* SAVE=path TAG=name N=1 GAP=steps WARM=steps */
import { serialize } from 'node:v8'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { SimHost } from './src/worker/simHost'
import { readUniverseFile } from './src/save/universeFile'
import { GalaxyTracker } from './src/galaxies/tracker'
import { haloHintsOf, haloRowsOf } from './src/galaxies/haloRows'
import { galaxyRowsOf } from './src/features/galaxyRecords/frame'
const e = process.env, P = '/private/tmp/claude-501/s/162941065142/scratchpad/'
mkdirSync(import.meta.dir + '/rec', { recursive: true })
const r: any = await readUniverseFile(new Uint8Array(readFileSync(P + e.SAVE + '.lifeborn')))
const host = new SimHost({ seed: r.seed, threads: 0, resume: { snapshot: r.snapshot, host: r.host } })
const tr = new GalaxyTracker(r.seed); if (r.page?.galaxies) tr.importState(r.page.galaxies)
const events: any[] = []
for (let i = 0; i < Number(e.WARM ?? 30); i++) host.region.step()
let ms = 5000
for (let k = 0; k < Number(e.N ?? 1); k++) {
  if (k) for (let i = 0; i < Number(e.GAP ?? 6); i++) host.region.step()
  const f: any = host.snapshot().frame
  tr.observe(f, f.time, ms += 2000, haloHintsOf(haloRowsOf(f.halos)), new Set(galaxyRowsOf(f.galaxies).map((q) => q.key)))
  const o: any = {}
  for (const key of Object.keys(f)) { const v = f[key]; if (ArrayBuffer.isView(v)) { const a = v as any; o[key] = a.length > f.count && a.length % f.count !== 0 && a.length < 2 * f.count && !/^(civ|world|halos|galaxies|impact|trip)/.test(key) ? a.slice(0, f.count) : a.slice() } else if (typeof v !== 'function') o[key] = v }
  o.seed = r.seed; o.link = tr.linkWorld; o.list = tr.list.map((g) => ({ ...g, members: [...g.members] })); o.borders = r.page?.chronicle ? null : null
  const n = `${e.TAG}${Number(e.N ?? 1) > 1 ? '-' + String(k).padStart(3, '0') : ''}`
  writeFileSync(import.meta.dir + '/rec/' + n + '.v8', serialize(o)); if (k % 10 === 0) console.log(n, f.time.toFixed(2), f.count, 'year', f.worldYear)
}
process.exit(0)
