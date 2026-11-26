import { GAME_SIM } from '../src/config'
import type { Region } from '../src/engine/region'
import { recordOf, SYSTEM_COMPONENT, type SystemRecord } from '../src/features/planetSystems'
import { isLost } from '../src/features/planetSystems/record'
import { HOST_KINDS } from '../src/features/planetSystems/types'
import { createGameRegion } from '../src/worker/simHost'
import { effectivePlanet, hazardRow, HEAVY_END_S, impactsInBin, scratchImpacts } from '../src/systems/bombardment'
import { formsAt } from '../src/systems/formation'
import { ageHost, habitabilityOf, hostTimeOf, isHabitable } from '../src/systems/habitability'
import { systemOfStar } from '../src/systems/seed'
import type { PlanetSpec } from '../src/systems/types'

const SEEDS = (process.env.SEEDS ?? '1').split(',').flatMap((part) => {
  const range = /^(\d+)\.\.(\d+)$/.exec(part.trim())
  return range === null ? [Number(part)] : Array.from({ length: Number(range[2]) - Number(range[1]) + 1 }, (_, k) => Number(range[1]) + k)
})
const DURATION = Number(process.env.DURATION ?? 1800)
const SAMPLE_S = 5
const LADDER_S = 1469
const MARKS = [600, DURATION]
const HOUR_S = 3600

interface Tally {
  exposure: { young: number; old: number }
  allOld: { exposure: number; hits: number; hitsTier4: number }
  hits: { young: number; old: number; tier4Young: number; tier4Old: number }
  worldHits: Map<string, number>
  showerBins: number
  hostSeconds: number
  lastShower: Map<number, number>
}

function ageOf(region: Region, record: SystemRecord, planet: PlanetSpec): number {
  return region.time - (record.bornAt ?? -Infinity) - formsAt(region.seed, record.sysId, planet)
}

function habitableNow(region: Region, hostIndex: number, planet: PlanetSpec, traits: number): boolean {
  const { bodies } = region
  const aged = ageHost(bodies.mass[hostIndex], null, hostTimeOf(bodies, hostIndex))
  return isHabitable(habitabilityOf(effectivePlanet(planet, traits, 0), aged.mass))
}

function runSeed(seed: number): void {
  const region = createGameRegion(seed, {})
  region.enqueue({ type: 'bang' })
  const tally: Tally = { exposure: { young: 0, old: 0 }, allOld: { exposure: 0, hits: 0, hitsTier4: 0 }, hits: { young: 0, old: 0, tier4Young: 0, tier4Old: 0 }, worldHits: new Map(), showerBins: 0, hostSeconds: 0, lastShower: new Map() }
  region.events.on('planetImpact', (event) => {
    const record = recordOf(region, event.hostId)
    const host = region.bodies.indexOf(event.hostId)
    if (record === undefined || host < 0) {
      return
    }
    const planet = systemOfStar(seed, record.sysId).planets[event.index]
    const key = `${record.sysId}:${event.index}`
    if (ageOf(region, record, planet) < HEAVY_END_S) {
      tally.worldHits.set(key, (tally.worldHits.get(key) ?? 0) + 1)
    } else {
      tally.allOld.hits++
      tally.allOld.hitsTier4 += event.tier === 4 ? 1 : 0
    }
    if (!habitableNow(region, host, planet, record.traits ?? 0)) {
      return
    }
    const young = ageOf(region, record, planet) < HEAVY_END_S
    tally.hits[young ? 'young' : 'old'] += 1
    tally.hits[young ? 'tier4Young' : 'tier4Old'] += event.tier === 4 ? 1 : 0
  })
  const sampleSteps = Math.round(SAMPLE_S / GAME_SIM.dt)
  const total = Math.round(DURATION / GAME_SIM.dt)
  const marked: { at: number; effective: number; base: number }[] = []
  const started = performance.now()
  for (let s = 1; s <= total; s++) {
    region.step()
    region.events.drain()
    if (s % sampleSteps === 0) {
      sample(region, seed, tally)
    }
    const mark = MARKS.find((at) => s === Math.round(at / GAME_SIM.dt))
    if (mark !== undefined) {
      marked.push({ at: mark, ...countHabitable(region, seed) })
    }
  }
  report(region, seed, tally, marked, (performance.now() - started) / 1000)
}

function sample(region: Region, seed: number, tally: Tally): void {
  const { bodies } = region
  for (let i = 0; i < bodies.count; i++) {
    if (!HOST_KINDS.includes(bodies.kind[i])) {
      continue
    }
    const record = recordOf(region, bodies.id[i])
    if (record === undefined) {
      continue
    }
    tally.hostSeconds += SAMPLE_S
    if (record.showerBin !== undefined && tally.lastShower.get(bodies.id[i]) !== record.showerBin) {
      tally.lastShower.set(bodies.id[i], record.showerBin)
      tally.showerBins++
    }
    for (const planet of systemOfStar(seed, record.sysId).planets) {
      if (isLost(record, planet) || ((record.never ?? 0) >>> planet.index & 1) !== 0 || ageOf(region, record, planet) < 0) {
        continue
      }
      if (planet.composition === 'rocky' || planet.composition === 'icy') {
        tally.allOld.exposure += ageOf(region, record, planet) >= HEAVY_END_S ? SAMPLE_S : 0
      }
      if (!habitableNow(region, i, planet, record.traits ?? 0)) {
        continue
      }
      tally.exposure[ageOf(region, record, planet) < HEAVY_END_S ? 'young' : 'old'] += SAMPLE_S
    }
  }
}

function countHabitable(region: Region, seed: number): { effective: number; base: number } {
  const { bodies } = region
  const out = { effective: 0, base: 0 }
  for (let i = 0; i < bodies.count; i++) {
    const record = HOST_KINDS.includes(bodies.kind[i]) ? recordOf(region, bodies.id[i]) : undefined
    if (record === undefined) {
      continue
    }
    for (const planet of systemOfStar(seed, record.sysId).planets) {
      if (isLost(record, planet) || ((record.never ?? 0) >>> planet.index & 1) !== 0 || ageOf(region, record, planet) < 0) {
        continue
      }
      out.effective += habitableNow(region, i, planet, record.traits ?? 0) ? 1 : 0
      out.base += habitableNow(region, i, planet, 0) ? 1 : 0
    }
  }
  return out
}

function ladderShare(region: Region, seed: number, habitableOnly: boolean): { worlds: number; clean: number } {
  const { bodies } = region
  const out = { worlds: 0, clean: 0 }
  const scratch = scratchImpacts()
  for (let i = 0; i < bodies.count; i++) {
    const record = HOST_KINDS.includes(bodies.kind[i]) ? recordOf(region, bodies.id[i]) : undefined
    if (record === undefined || record.bornAt === undefined) {
      continue
    }
    const row = hazardRow(seed, record.sysId)
    for (const planet of row.planets) {
      if (isLost(record, planet) || ((record.never ?? 0) >>> planet.index & 1) !== 0 || ageOf(region, record, planet) < 0 || (habitableOnly && !habitableNow(region, i, planet, record.traits ?? 0))) {
        continue
      }
      const from = Math.ceil(record.bornAt + formsAt(seed, record.sysId, planet) + HEAVY_END_S)
      let none = true
      for (let bin = from; bin < from + LADDER_S && none; bin++) {
        const n = impactsInBin(row, bin, record.bornAt, false, scratch)
        for (let j = 0; j < n && none; j++) {
          none = scratch[j].slot !== planet.index
        }
      }
      out.worlds++
      out.clean += none ? 1 : 0
    }
  }
  return out
}

function wetShares(region: Region, seed: number): string {
  const { bodies } = region
  const before = { n: 0, wet: 0 }
  const after = { n: 0, wet: 0, bare: 0, wetBit: 0 }
  const flips = new Map<string, number>()
  let zone = 0
  for (let i = 0; i < bodies.count; i++) {
    const record = HOST_KINDS.includes(bodies.kind[i]) ? recordOf(region, bodies.id[i]) : undefined
    if (record === undefined) {
      continue
    }
    const aged = ageHost(bodies.mass[i], null, hostTimeOf(bodies, i))
    for (const planet of systemOfStar(seed, record.sysId).planets) {
      if (isLost(record, planet) || ((record.never ?? 0) >>> planet.index & 1) !== 0 || ageOf(region, record, planet) < 0 || planet.composition !== 'rocky') {
        continue
      }
      const eff = effectivePlanet(planet, record.traits ?? 0, 0)
      if (ageOf(region, record, planet) >= HEAVY_END_S) {
        before.n++
        before.wet += planet.wet ? 1 : 0
        after.n++
        after.wet += eff.wet && eff.bare !== true ? 1 : 0
        after.wetBit += eff.wet ? 1 : 0
        after.bare += eff.bare === true ? 1 : 0
      }
      const was = habitabilityOf(planet, aged.mass)
      const now = habitabilityOf(eff, aged.mass)
      if (was.inHabitableZone) {
        zone++
        if (was.cls !== now.cls) {
          flips.set(`${was.cls}>${now.cls}`, (flips.get(`${was.cls}>${now.cls}`) ?? 0) + 1)
        }
      }
    }
  }
  const flipTotal = [...flips.values()].reduce((a, b) => a + b, 0)
  const list = [...flips.entries()].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(', ')
  return `wet share of rocky worlds past the heavy era: before ${(before.wet / Math.max(1, before.n)).toFixed(3)} after (wet bit) ${(after.wetBit / Math.max(1, after.n)).toFixed(3)}, after (wet and not bare) ${(after.wet / Math.max(1, after.n)).toFixed(3)}, bare share ${(after.bare / Math.max(1, after.n)).toFixed(3)} (n ${before.n}); class flips in zone ${flipTotal} of ${zone} (${((100 * flipTotal) / Math.max(1, zone)).toFixed(1)} per 100): ${list}`
}

function report(region: Region, seed: number, tally: Tally, marked: { at: number; effective: number; base: number }[], wall: number): void {
  const old = tally.exposure.old / HOUR_S
  const young = tally.hits.young
  const heavy = [...tally.worldHits.values()]
  const hours = tally.exposure.old / HOUR_S
  const ladders = ladderShare(region, seed, true)
  const laddersAll = ladderShare(region, seed, false)
  const passes = tally.showerBins / Math.max(1, tally.hostSeconds)
  console.log(`seed ${seed} ${DURATION}s wall ${wall.toFixed(0)}s`)
  console.log(`  habitable exposure: young ${tally.exposure.young.toFixed(0)} world-s, old ${tally.exposure.old.toFixed(0)} world-s`)
  console.log(`  tier3or4 per habitable world-hour, old worlds: ${(tally.hits.old / Math.max(1e-9, hours)).toFixed(3)} (${tally.hits.old} hits over ${old.toFixed(3)} world-hours; tier4 ${tally.hits.tier4Old})`)
  console.log(`  young habitable worlds: ${young} hits (tier4 ${tally.hits.tier4Young}) over ${(tally.exposure.young / HEAVY_END_S).toFixed(1)} world-heavy-eras = ${(young / Math.max(1e-9, tally.exposure.young / HEAVY_END_S)).toFixed(2)} per heavy era`)
  console.log(`  all target worlds hit in their first ${HEAVY_END_S}s of age: ${heavy.length} worlds, mean ${(heavy.reduce((a, b) => a + b, 0) / Math.max(1, heavy.length)).toFixed(2)} hits`)
  console.log(`  ladders clean over ${LADDER_S} game-s after the heavy era (pure base stream, habitable worlds now): ${ladders.clean} of ${ladders.worlds} = ${(ladders.clean / Math.max(1, ladders.worlds)).toFixed(3)}`)
  console.log(`  ladders clean, all rocky and icy targets: ${laddersAll.clean} of ${laddersAll.worlds} = ${(laddersAll.clean / Math.max(1, laddersAll.worlds)).toFixed(3)}`)
  const allHours = tally.allOld.exposure / HOUR_S
  console.log(`  tier3or4 per target world-hour, all old rocky and icy worlds (showers included): ${(tally.allOld.hits / Math.max(1e-9, allHours)).toFixed(3)} (${tally.allOld.hits} hits, tier4 ${tally.allOld.hitsTier4}, over ${allHours.toFixed(2)} world-hours)`)
  console.log(`  ${wetShares(region, seed)}`)
  for (const m of marked) {
    console.log(`  habitable worlds at ${m.at}s: with impacts ${m.effective}, without ${m.base} (${((100 * (m.effective - m.base)) / Math.max(1, m.base)).toFixed(1)}%)`)
  }
  console.log(`  shower marks per host-second: ${passes.toFixed(4)} (${tally.showerBins} over ${tally.hostSeconds.toFixed(0)} host-s; one per ${(1 / Math.max(1e-9, passes)).toFixed(0)} host-s)`)
  const records = region.component<SystemRecord>(SYSTEM_COMPONENT).size
  console.log(`  hosts with records ${records}`)
}

for (const seed of SEEDS) {
  runSeed(seed)
}
