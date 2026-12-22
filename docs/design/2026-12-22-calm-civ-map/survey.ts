import { readFileSync } from 'node:fs'
import { SimHost } from './src/worker/simHost'
import { readUniverseFile } from './src/save/universeFile'
import { GalaxyTracker } from './src/galaxies/tracker'
import { haloHintsOf, haloRowsOf } from './src/galaxies/haloRows'
import { galaxyRowsOf } from './src/features/galaxyRecords/frame'
import { CivBook } from './src/app/civBook'
const P = '/private/tmp/claude-501/s/162941065142/scratchpad/'
for (const p of process.argv.slice(2)) {
  const r: any = await readUniverseFile(new Uint8Array(readFileSync(P + p + '.lifeborn')))
  let host: SimHost
  try { host = new SimHost({ seed: r.seed, threads: 0, resume: { snapshot: r.snapshot, host: r.host } }) } catch (e) { console.log(p, 'ERR', String(e).slice(0, 200)); continue }
  const tr = new GalaxyTracker(r.seed); if (r.page?.galaxies) tr.importState(r.page.galaxies)
  for (let i = 0; i < 30; i++) host.region.step()
  const f: any = host.snapshot().frame
  tr.observe(f, f.time, 5000, haloHintsOf(haloRowsOf(f.halos)), new Set(galaxyRowsOf(f.galaxies).map((q) => q.key)))
  const b = new CivBook(); b.read(f)
  let marks = 0; for (let k = 0; k < b.count; k++) if (b.isMark(k)) marks++
  console.log('##', p, 'seed', r.seed, 't', f.time | 0, 'bodies', f.count, 'civs', b.civs.size, 'lights', b.count - marks, 'marks', marks, 'ships', b.shipCount, 'swarms', f.civSwarms?.length, 'page', Object.keys(r.page ?? {}).join(','))
  const pats = new Map<number, number>(); for (const c of b.civs.values()) pats.set(c.pattern, (pats.get(c.pattern) ?? 0) + 1); console.log('  patterns', JSON.stringify([...pats]))
  for (const g of tr.list) { const by = new Map<number, number>(); for (let k = 0; k < b.count; k++) if (!b.isMark(k) && g.members.has(b.host[k])) by.set(b.civ[k], (by.get(b.civ[k]) ?? 0) + 1); let homes = 0; for (const c of b.civs.values()) if (g.members.has(c.homeHost) || g.members.has(c.seatHost)) homes++; if (g.count > 25 || by.size) console.log('   ', g.uid, g.name, 'n', g.count, 'R', g.radius | 0, 'at', g.cx | 0, g.cy | 0, 'peoples', by.size, 'homes', homes, [...by.values()].sort((x, y) => y - x).slice(0, 12).join(',')) }
}
process.exit(0)
