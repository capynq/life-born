import { readFileSync, writeFileSync } from 'node:fs'
import { serialize } from 'node:v8'
import { SimHost } from './src/worker/simHost'
import { readUniverseFile } from './src/save/universeFile'
import { GalaxyTracker } from './src/galaxies/tracker'
import { haloHintsOf, haloRowsOf } from './src/galaxies/haloRows'
import { galaxyRowsOf } from './src/features/galaxyRecords/frame'
const P = '/private/tmp/claude-501/s/162941065142/scratchpad/', [, , save, secs, tag] = process.argv
const r: any = await readUniverseFile(new Uint8Array(readFileSync(P + save + '.lifeborn')))
const host = new SimHost({ seed: r.seed, threads: 0, resume: { snapshot: r.snapshot, host: r.host } }); const tr = new GalaxyTracker(r.seed); if (r.page?.galaxies) tr.importState(r.page.galaxies)
const w0 = performance.now(); let ms = 5000, found = 0, best = 0; const seen = new Set<string>(), borders = new Set<number>()
while ((performance.now() - w0) / 1000 < Number(secs)) {
  for (let i = 0; i < 3; i++) host.region.step()
  const f: any = host.snapshot().frame, R = f.civRows, C = 26
  for (const e of f.events ?? []) if (/^civ/.test(e.type)) { const k = e.type; if (!seen.has(k)) { seen.add(k); console.log('event', JSON.stringify(e).slice(0, 200)) } }
  for (let o = 0; o + C <= R.length; o += C) if (R[o + 13] === 11 && R[o + 9] > best) {
    best = R[o + 9]; found++
    tr.observe(f, f.time, ms += 2000, haloHintsOf(haloRowsOf(f.halos)), new Set(galaxyRowsOf(f.galaxies).map((q) => q.key)))
    let fac = 0; const L = f.civLights; for (let q = 0; q < L.length; q += 16) if (L[q + 2] === R[o] && L[q + 6] >= 0 && (L[q + 6] & 2)) fac++
    console.log('CIVIL WAR civ', R[o], 'lights', R[o + 9], 'faction', fac, 't', f.time, 'galaxy', R[o + 5])
    const x: any = {}; for (const key of Object.keys(f)) { const v = f[key]; if (ArrayBuffer.isView(v)) x[key] = (v as any).slice(); else if (typeof v !== 'function') x[key] = v }
    x.seed = r.seed; x.link = tr.linkWorld; x.list = tr.list.map((g) => ({ ...g, members: [...g.members] })); writeFileSync(import.meta.dir + `/rec/${tag}.v8`, serialize(x))
  }
}
console.log(save, 'ended at', host.region.time, 'steps/s', host.region.time, 'found', found)
process.exit(0)
