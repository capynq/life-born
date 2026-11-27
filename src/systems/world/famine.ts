import { BLIGHT, LOG, SALT, WORLD } from './config'
import type { Land } from './land'
import { excessOf } from './plague'
import { addLog, draw } from './state'
import type { Blight, CivVars, WorldState } from './types'

const SETTLED_FARM = 2
const risk = new Uint8Array(WORLD.regions)
const fresh = new Int16Array(WORLD.regions)

/* The fields at risk in a famine that began in `start` (design 4.8): farmed regions drier than the farmed median, plus a keyed 15 to 30% of the rest. A pure function of the land, the farmed set and the start year, so every tick of the famine reads the same set. */
const memo = { land: null as Land | null, seed: -1, civ: -1, start: -1, n: 0, farmed: new Uint8Array(WORLD.regions) }

function atRisk(s: WorldState, land: Land, start: number): number {
  let same = memo.land === land && memo.seed === s.seed && memo.civ === s.civ && memo.start === start
  for (const r of land.habList) {
    const f = s.settled[r] === SETTLED_FARM ? 1 : 0
    same = same && memo.farmed[r] === f
    memo.farmed[r] = f
  }
  if (same) {
    return memo.n
  }
  memo.land = land
  memo.seed = s.seed
  memo.civ = s.civ
  memo.start = start
  memo.n = riskOf(s, land, start)
  return memo.n
}

function riskOf(s: WorldState, land: Land, start: number): number {
  risk.fill(0)
  const rains: number[] = []
  for (const r of land.habList) {
    if (s.settled[r] === SETTLED_FARM) {
      rains.push(land.rain[r])
    }
  }
  if (rains.length === 0) {
    return 0
  }
  rains.sort((a, b) => a - b)
  const median = rains[Math.floor(rains.length / 2)]
  const extra = WORLD.famineExtra[0] + (WORLD.famineExtra[1] - WORLD.famineExtra[0]) * draw(s, 0, start, SALT.famine)
  let n = 0
  for (const r of land.habList) {
    if (s.settled[r] === SETTLED_FARM && (land.rain[r] < median || draw(s, r, start, SALT.famine + 1) < extra)) {
      risk[r] = 1
      n++
    }
  }
  return n
}

/* The civ's famine pattern starts: the driest one to famineSeeds fields at risk fail first. */
export function startFamine(s: WorldState, land: Land, year: number, end: number): void {
  if (atRisk(s, land, year) === 0) {
    return
  }
  s.hungerAt.fill(-1)
  s.fedAt.fill(-1)
  s.blights = s.blights.filter((b) => b.kind !== BLIGHT.famine)
  const dry = land.habList.filter((r) => risk[r] === 1).sort((a, b) => land.rain[a] - land.rain[b] || a - b)
  const seeds = 1 + Math.floor(draw(s, 1, year, SALT.famine) * WORLD.famineSeeds)
  for (const r of dry.slice(0, seeds)) {
    s.hungerAt[r] = year
  }
  s.blights.push({ kind: BLIGHT.famine, start: year, end, origin: dry[0], met: 0 })
  addLog(s, year, LOG.famine, -1, -1, dry[0])
}

function starving(s: WorldState, r: number, b: Blight): boolean {
  return s.hungerAt[r] >= b.start && s.fedAt[r] < 0
}

/* One tick of a running famine: starving fields lose famineLoss of their people a blight tick while the world holds more than the civ's total, and the failure spreads to bordering fields at risk with chance famineHop a blight tick. Once the cover hit is met, or at the pattern's end, every struck field starts to recover. */
export function spreadFamine(s: WorldState, land: Land, b: Blight, v: CivVars, from: number, year: number): void {
  const dt = Math.min(year, b.end) - Math.max(from, b.start)
  if (dt > 0 && b.met === 0) {
    atRisk(s, land, b.start)
    const chance = 1 - Math.pow(1 - WORLD.famineHop, dt / WORLD.blightTick)
    let n = 0
    for (const r of land.habList) {
      if (risk[r] === 0 || s.hungerAt[r] >= b.start) {
        continue
      }
      for (let e = land.eStart[r]; e < land.eStart[r + 1]; e++) {
        if (starving(s, land.eTo[e], b)) {
          if (draw(s, r, year, SALT.famine + 2) < chance) {
            fresh[n++] = r
          }
          break
        }
      }
    }
    for (let i = 0; i < n; i++) {
      s.hungerAt[fresh[i]] = year
    }
    let room = excessOf(s, land, v)
    const keep = Math.pow(1 - WORLD.famineLoss, dt / WORLD.blightTick)
    for (const r of land.habList) {
      if (room > 0 && starving(s, r, b)) {
        const loss = Math.min(s.pop[r] * (1 - keep), room)
        s.pop[r] -= loss
        room -= loss
      }
    }
    b.met = room <= 0 ? 1 : 0
  }
  if (b.met === 1 || year >= b.end) {
    let struck = 0
    for (const r of land.habList) {
      if (starving(s, r, b)) {
        s.fedAt[r] = year
      }
      struck += s.hungerAt[r] >= b.start ? 1 : 0
    }
    if (b.end > year) {
      b.end = year
    }
    addLog(s, year, LOG.famineEnded, struck, -1, b.origin)
  }
}
