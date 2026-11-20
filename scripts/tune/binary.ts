import { GAME_SIM } from '../../src/config'
import type { Region } from '../../src/engine/region'
import { BINARY_COMPONENT, type PairRecord } from '../../src/features/binaries'
import { lostCause } from '../../src/systems/lost'
import { recordOf } from '../../src/features/planetSystems'
import { binaryCounters } from '../../src/features/starLedger'
import { Kind } from '../../src/sim/bodies'
import { bodyStateHash } from '../../src/sim/stateHash'
import { createGameRegion } from '../../src/worker/simHost'
import { keepsPlanet, stableRange, systemLight, type PairStageLabel } from '../../src/systems/binary'
import { planetStateFromLight } from '../../src/systems/classify'
import { starLight } from '../../src/systems/star'
import { systemOfStar } from '../../src/systems/seed'
import { env, SEEDS, SIM_SECONDS } from './env'
import { median } from './stats'
import { fmt } from './report'

const HABITABLE_CLASSES: readonly string[] = ['ocean', 'temperate']
const HOLE_BINS = [150, 400, 1000, 2500] as const

function habitableWorlds(region: Region): number {
  return countWorlds(region, true)
}

function planetsPresent(region: Region): number {
  return countWorlds(region, false)
}

function countWorlds(region: Region, habitableOnly: boolean): number {
  if (!region.hasComponent(BINARY_COMPONENT)) {
    return countHabitable(region, () => null, habitableOnly)
  }
  const pairs = region.component<PairRecord>(BINARY_COMPONENT)
  return countHabitable(region, (id) => pairs.get(id) ?? null, habitableOnly)
}

function countHabitable(region: Region, pairOf: (id: number) => PairRecord | null, habitableOnly: boolean): number {
  const { bodies } = region
  let count = 0
  for (let i = 0; i < bodies.count; i++) {
    if (bodies.kind[i] !== Kind.Star) {
      continue
    }
    const id = bodies.id[i]
    const record = recordOf(region, id)
    if (record === undefined) {
      continue
    }
    const pair = pairOf(id)
    const lum = pair === null ? starLight(bodies.mass[i]).lum : systemLight(pair.mA, pair.mB, pair.regime, pair.stage as PairStageLabel)
    const range = pair === null ? undefined : stableRange(pair.a0, pair.e, pair.regime)
    for (const planet of systemOfStar(region.seed, id).planets) {
      if (lostCause(planet, record.mask, record.cut) !== null) {
        continue
      }
      if (range !== undefined && !keepsPlanet(range, planet.x)) {
        continue
      }
      if (!habitableOnly || HABITABLE_CLASSES.includes(planetStateFromLight(planet, lum).cls)) {
        count++
      }
    }
  }
  return count
}

export function binaryTune(): void {
  const duration = env.DURATION !== undefined ? Number(env.DURATION) : 1200
  for (const seed of SEEDS) {
    const on = createGameRegion(seed, { threads: 0, binaries: true })
    const off = createGameRegion(seed, { threads: 0, binaries: false })
    on.enqueue({ type: 'bang' })
    off.enqueue({ type: 'bang' })
    let onMs = 0
    let offMs = 0
    let steps = 0
    let firstDivergence = -1
    let peakAccreting = 0
    let peakOwed = 0
    let typeIa = 0
    let runaways = 0
    const novaTimes = new Map<number, number[]>()
    const holeBins = HOLE_BINS.map(() => ({ all: 0, tidal: 0 }))
    const holeBin = (mass: number): number => {
      const bin = HOLE_BINS.findIndex((edge) => mass < edge)
      return bin < 0 ? HOLE_BINS.length - 1 : bin
    }
    while (on.time < duration) {
      const a = performance.now()
      on.step()
      onMs += performance.now() - a
      const b = performance.now()
      off.step()
      offMs += performance.now() - b
      steps++
      if (firstDivergence < 0 && steps % 10 === 0 && bodyStateHash(on.bodies) !== bodyStateHash(off.bodies)) {
        firstDivergence = on.time
      }
      let accreting = 0
      for (const [, record] of on.component<PairRecord>(BINARY_COMPONENT).entries()) {
        if (record.stage === 'accreting') {
          accreting++
        }
      }
      peakAccreting = Math.max(peakAccreting, accreting)
      for (const event of on.events.drain()) {
        if (event.type === 'nova') {
          const list = novaTimes.get(event.sysId) ?? []
          list.push(event.time)
          novaTimes.set(event.sysId, list)
        } else if (event.type === 'typeIa') {
          typeIa++
        } else if (event.type === 'blackHoleCapture') {
          const hole = on.bodies.indexOf(event.holeId)
          const bin = holeBin(hole < 0 ? 0 : on.bodies.mass[hole] - event.mass)
          holeBins[bin].all++
          if (event.tidal) {
            holeBins[bin].tidal++
          }
        }
      }
      off.events.drain()
    }
    const counters = binaryCounters(on)
    peakOwed = counters.owedPeak
    runaways = counters.runaways
    const recurrence = [...novaTimes.values()].flatMap((list) => list.slice(1).map((t, k) => t - list[k]))
    const onStars = Array.from({ length: on.bodies.count }, (_, i) => i).filter((i) => on.bodies.kind[i] === Kind.Star)
    const offStars = Array.from({ length: off.bodies.count }, (_, i) => i).filter((i) => off.bodies.kind[i] === Kind.Star)
    const olderOn = onStars.filter((i) => on.bodies.age[i] > 300).length
    const olderOff = offStars.filter((i) => off.bodies.age[i] > 300).length
    console.log(
      `binary-tune seed ${seed} t=${on.time.toFixed(0)}s steps ${steps}`,
    )
    console.log(
      `  born ${counters.born} by-mass <4 ${counters.bornByMass[0]} 4-8 ${counters.bornByMass[1]} 8-19 ${counters.bornByMass[2]} 19+ ${counters.bornByMass[3]} | close ${counters.bornByRegime.close} mid ${counters.bornByRegime.mid} wide ${counters.bornByRegime.wide}`,
    )
    console.log(
      `  accreting peak ${peakAccreting} started ${counters.accretionStarts} | common-envelopes ${counters.commonEnvelopes} wd-deaths ${counters.wdDeaths} pair-breaks ${counters.pairBreaks} runaways ${runaways}`,
    )
    console.log(
      `  novae ${counters.novae} first-nova ${counters.firstNovaTime < 0 ? 'none' : counters.firstNovaTime.toFixed(1)}s median-recurrence ${fmt(median(recurrence))}s typeIa ${typeIa} peak-owed ${peakOwed.toExponential(2)}`,
    )
    console.log(
      `  captures by hole mass ${HOLE_BINS.map((edge, k) => `<${edge}: ${holeBins[k].all} (tidal ${holeBins[k].tidal})`).join(', ')}`,
    )
    console.log(
      `  first divergence vs off ${firstDivergence < 0 ? 'none' : `${firstDivergence.toFixed(1)}s`} | mean step ms on ${(onMs / steps).toFixed(3)} off ${(offMs / steps).toFixed(3)} (+${(((onMs - offMs) / offMs) * 100).toFixed(1)}%)`,
    )
    console.log(
      `  planets present on ${planetsPresent(on)} off ${planetsPresent(off)} | habitable worlds on ${habitableWorlds(on)} off ${habitableWorlds(off)} | stars older than 300 s on ${olderOn} off ${olderOff}`,
    )
  }
}
export function divergenceVsOff(seed: number): string {
  const on = createGameRegion(seed, { threads: 0 })
  const off = createGameRegion(seed, { threads: 0, halos: false, smbh: false })
  on.enqueue({ type: 'bang' })
  off.enqueue({ type: 'bang' })
  const totalSteps = Math.round(SIM_SECONDS / GAME_SIM.dt)
  for (let s = 1; s <= totalSteps; s++) {
    on.step()
    off.step()
    if (bodyStateHash(on.bodies) !== bodyStateHash(off.bodies)) {
      return `compare-off seed ${seed}: first divergence at ${on.time.toFixed(2)}s (step ${s})`
    }
  }
  return `compare-off seed ${seed}: identical to ${SIM_SECONDS}s`
}
