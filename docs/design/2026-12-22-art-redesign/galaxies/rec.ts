/* Records real frames of the sim with the page tracker's galaxies. SEED=1 TO=1500 or SAVE=name TO=+300 */
import { serialize } from 'node:v8'
import { readFileSync, writeFileSync } from 'node:fs'
import { SimHost } from './src/worker/simHost'
import { GalaxyTracker } from './src/galaxies/tracker'
import { haloHintsOf, haloRowsOf } from './src/galaxies/haloRows'
import { galaxyRowsOf } from './src/features/galaxyRecords/frame'
import { readUniverseFile } from './src/save/universeFile'
const e = process.env
const OUT = import.meta.dir + '/rec/'
const seed = Number(e.SEED ?? 1), save = e.SAVE
let host: SimHost, tr: GalaxyTracker
if (save) {
  const r: any = await readUniverseFile(new Uint8Array(readFileSync(import.meta.dir + '/../../fastage/' + save + '.lifeborn')))
  host = new SimHost({ seed: r.seed, threads: 0, resume: { snapshot: r.snapshot, host: r.host } }); tr = new GalaxyTracker(r.seed); if (r.page?.galaxies) tr.importState(r.page.galaxies)
} else { host = new SimHost({ seed, threads: 0 }); tr = new GalaxyTracker(seed); host.handle({ type: 'command', command: { type: 'bang' } }) }
const KEEP = ['time', 'epochTime', 'period', 'originX', 'originY', 'hubble', 'scale', 'count', 'id', 'kind', 'x', 'y', 'vx', 'vy', 'radius', 'mass', 'flags', 'age', 'life', 'sysId', 'z', 'pairStage', 'pairMassA', 'pairMassB', 'pairSep', 'holeState', 'rot', 'rotAge', 'feed', 'holeJet', 'halos', 'galaxies']
const t0 = host.region.time, end = t0 + Number(e.TO ?? 1500), every = Number(e.EVERY ?? 60), from = Number(e.FROM ?? 0)
let next = t0 + (save ? 0 : from), ms = 0; const w0 = performance.now()
const grab = (): void => {
  const f: any = host.snapshot().frame
  tr.observe(f, f.time, ms += 2000, haloHintsOf(haloRowsOf(f.halos)), new Set(galaxyRowsOf(f.galaxies).map((r) => r.key)))
  if (f.time + 1e-6 < next) return
  next += every
  const o: any = {}; for (const k of KEEP) o[k] = ArrayBuffer.isView(f[k]) ? (f[k] as any).slice(0, k === 'halos' || k === 'galaxies' ? undefined : f.count) : f[k]
  o.seed = host.region.seed; o.list = tr.list.map((g) => ({ ...g, members: [...g.members] })); o.link = tr.linkWorld
  const name = `${e.FINE ?? ''}${save ?? 's' + seed}-${e.FINE ? (f.time - t0).toFixed(2) : Math.round(f.time)}`
  writeFileSync(OUT + name + '.v8', serialize(o))
  console.log(name, 'wall', ((performance.now() - w0) / 1000).toFixed(0), 'bodies', f.count, tr.list.filter((g) => g.established && g.count >= 8).map((g) => `${g.name}:${g.count}:${g.morph.slice(0, 6)}:${g.radius.toFixed(0)}`).join(' '))
}
grab()
const TS = Math.min(16, every)
let nt = host.region.time + TS
while (host.region.time < end) { host.region.step(); if (host.region.time + 1e-6 >= nt) { nt += TS; grab() } }
process.exit(0)
