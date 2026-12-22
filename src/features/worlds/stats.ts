import type { Region } from '../../engine/region'

/* The world model's cost counters for the speed gate (design 4.9): a tally per region, never state. Ticks are split by schedule: the watched world's and a catch-up's count every tick, war ticks included, and the background's count budget units (a whole tick with the war ticks before it); `worstStep` is the most of both one step's pass ran; `builds` counts finished lands and `slices` every slice run; `calls` and `rows` count the key script's reads and the rows it wrote, `resettles` the fresh records founded for a people back on its lost birth world. `live`, `records` and `owing` are as of the last pass. */
export interface WorldStats {
  passes: number
  background: number
  watched: number
  catchUp: number
  worstStep: number
  slices: number
  builds: number
  calls: number
  rows: number
  resettles: number
  live: number
  records: number
  owing: number
}

const fresh = (): WorldStats => ({ passes: 0, background: 0, watched: 0, catchUp: 0, worstStep: 0, slices: 0, builds: 0, calls: 0, rows: 0, resettles: 0, live: 0, records: 0, owing: 0 })

const tallies = new WeakMap<Region, WorldStats>()

function tallyOf(region: Region): WorldStats {
  let tally = tallies.get(region)
  if (tally === undefined) {
    tally = fresh()
    tallies.set(region, tally)
  }
  return tally
}

export function countScript(region: Region, field: 'calls' | 'rows' | 'resettles', n: number): void {
  tallyOf(region)[field] += n
}

export function countTicks(region: Region, field: 'background' | 'watched' | 'catchUp', n: number): void {
  tallyOf(region)[field] += n
}

export function countSlice(region: Region, built: boolean): void {
  const tally = tallyOf(region)
  tally.slices++
  tally.builds += built ? 1 : 0
}

export function countPass(region: Region, ticks: number, live: number, records: number, owing: number): void {
  const tally = tallyOf(region)
  tally.passes++
  tally.worstStep = Math.max(tally.worstStep, ticks)
  tally.live = live
  tally.records = records
  tally.owing = owing
}

/* The counters since the last reset (a copy); `reset` starts a new window. */
export function worldStats(region: Region, reset = false): WorldStats {
  const tally = tallyOf(region)
  const out = { ...tally }
  if (reset) {
    tallies.set(region, { ...fresh(), live: tally.live, records: tally.records, owing: tally.owing })
  }
  return out
}
