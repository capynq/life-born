import { GAME_SIM } from '../../src/config'
import { wrapDelta } from '../../src/sim/period'
import { buildGraph, richness, type LightGraph } from '../../src/systems/civ/graph'
import type { CivRecording, LightRow, Snap } from './types'

/* The real light graph of one recording and the sim events a replay feeds the model, in step order. The graph is static (the C1 model's input), so every light the recording ever saw open is in it, placed at one reference mark: at its own place there if it was open then, else at its offset from its galaxy's centre carried to that galaxy's (or its successor's) centre at the mark, else by its comoving place. Until a light opens, and after it closes, its galaxy column holds a key of its own (-2 - index), so no civ settles it. */

export const STEPS_PER_SEC = Math.round(1 / GAME_SIM.dt)
/* A22: a home's habitable end 100 Myr ahead is 36 game-s at the default 2.78 Myr per game-s. */
const WARN_SECONDS = 36

export type Happening =
  | { kind: 'open'; step: number; light: number; key: number }
  | { kind: 'close'; step: number; light: number; dwarf: boolean }
  | { kind: 'merge'; step: number; from: number; to: number }
  | { kind: 'minds'; step: number; light: number; slot: number; ice: boolean }
  | { kind: 'fall'; step: number; light: number; slot: number }
  | { kind: 'warn'; step: number; light: number; slot: number }

export interface Timeline {
  seed: number
  graph: LightGraph
  rows: LightRow[]
  indexOfSys: Map<number, number>
  happenings: Happening[]
  startStep: number
  endStep: number
  /* Per sample time (rounded epoch s): live record key -> [open lights, big]. */
  open: Map<number, Map<number, [number, number]>>
  unresolvedMinds: number
  keyDrift: number
  ref: number
}

const ORDER: Record<Happening['kind'], number> = { merge: 0, close: 1, open: 2, minds: 3, warn: 4, fall: 5 }

export const stepOf = (t: number, offset = 0): number => Math.round((t - offset) * STEPS_PER_SEC)

function liveKeyAt(merges: CivRecording['merges'], key: number, t: number): number {
  let at = key
  for (let hops = 0; hops < 64; hops++) {
    const next = merges.find((m) => m.from === at && m.t <= t + 1e-6)
    if (next === undefined || next.to < 0) {
      return at
    }
    at = next.to
  }
  return at
}

function placeOf(rec: CivRecording, row: LightRow, snapAt: Map<number, Snap>, ref: number): [number, number] {
  const own = row.at[String(ref)]
  if (own !== undefined) {
    return [own[0], own[1]]
  }
  const early = row.last < ref
  const t = early ? row.last : row.first
  const x = early ? row.xLast : row.xFirst
  const y = early ? row.yLast : row.yFirst
  const key = early ? row.keyLast : row.keyFirst
  const then = snapAt.get(Math.round(t))
  const there = snapAt.get(ref)!
  if (then === undefined) {
    return [x, y]
  }
  const home = key >= 0 ? then.galaxies[String(key)] : undefined
  const target = key >= 0 ? there.galaxies[String(liveKeyAt(rec.merges, key, ref))] : undefined
  if (home !== undefined && target !== undefined) {
    return [target[0] + wrapDelta(x - home[0], then.size), target[1] + wrapDelta(y - home[1], then.size)]
  }
  const fx = (((x - then.lowX) % then.size) + then.size) % then.size
  const fy = (((y - then.lowY) % then.size) + then.size) % then.size
  return [there.lowX + (fx / then.size) * there.size, there.lowY + (fy / then.size) * there.size]
}

/* The galaxy a light is placed in: its key at the reference mark when open then (so its place and galaxy agree), else the key of the sight it was placed by. Mergers before the light opens are applied to that key by the replay as they come. */
function keyOf(row: LightRow, ref: number): number {
  const own = row.at[String(ref)]
  if (own !== undefined) {
    return own[2]
  }
  return row.last < ref ? row.keyLast : row.keyFirst
}

export function buildTimeline(rec: CivRecording, ref = 3600): Timeline {
  const snapAt = new Map<number, Snap>()
  for (const s of rec.snaps) {
    snapAt.set(Math.round(s.t), s)
  }
  if (!snapAt.has(ref)) {
    throw new Error(`no sample at the reference mark ${ref}`)
  }
  const rows = rec.lights
  const n = rows.length
  const x = new Float64Array(n)
  const y = new Float64Array(n)
  const rich = new Float64Array(n)
  const galaxy = new Int32Array(n)
  const sys = new Int32Array(n)
  const indexOfSys = new Map<number, number>()
  let keyDrift = 0
  rows.forEach((row, i) => {
    ;[x[i], y[i]] = placeOf(rec, row, snapAt, ref)
    rich[i] = richness({ belts: row.belts, giants: row.giants, icyMoons: row.icy, z: row.z, mass: row.mass })
    galaxy[i] = -2 - i
    sys[i] = row.sys
    indexOfSys.set(row.sys, i)
    if (row.keyFirst !== row.keyLast && liveKeyAt(rec.merges, row.keyFirst, row.last) !== row.keyLast) {
      keyDrift++
    }
  })
  const graph = buildGraph({ x, y, rich, galaxy, sys, period: snapAt.get(ref)!.size, open: new Uint8Array(n) })
  const startStep = stepOf(rec.start, rec.offset)
  const endStep = stepOf(rec.end, rec.offset)
  const lastSample = rec.snaps[rec.snaps.length - 1].t
  const happenings: Happening[] = []
  rows.forEach((row, i) => {
    happenings.push({ kind: 'open', step: Math.max(startStep, stepOf(row.first, rec.offset)), light: i, key: keyOf(row, ref) })
    if (row.last < lastSample - 1e-6) {
      happenings.push({ kind: 'close', step: stepOf(row.last + rec.every, rec.offset), light: i, dwarf: row.dwarf > row.last })
    }
  })
  for (const m of rec.merges) {
    if (m.to >= 0) {
      happenings.push({ kind: 'merge', step: Math.max(startStep, stepOf(m.t, rec.offset)), from: m.from, to: m.to })
    }
  }
  let unresolvedMinds = 0
  for (const m of rec.minds) {
    const light = indexOfSys.get(m.sys)
    if (light === undefined || m.t > rec.end) {
      unresolvedMinds += light === undefined ? 1 : 0
      continue
    }
    happenings.push({ kind: 'minds', step: Math.max(startStep, stepOf(m.t, rec.offset)), light, slot: m.slot, ice: m.mode === 2 })
  }
  for (const f of rec.falls) {
    const light = indexOfSys.get(f.sys)
    if (light === undefined) {
      continue
    }
    happenings.push({ kind: 'fall', step: Math.max(startStep, stepOf(f.t, rec.offset)), light, slot: f.slot })
    if (f.cause === 1) {
      happenings.push({ kind: 'warn', step: Math.max(startStep, stepOf(f.t - WARN_SECONDS, rec.offset)), light, slot: f.slot })
    }
  }
  happenings.sort((a, b) => a.step - b.step || ORDER[a.kind] - ORDER[b.kind])
  const open = new Map<number, Map<number, [number, number]>>()
  for (const s of rec.snaps) {
    const m = new Map<number, [number, number]>()
    for (const [key, g] of Object.entries(s.galaxies)) {
      m.set(Number(key), [g[2], g[4]])
    }
    open.set(Math.round(s.t), m)
  }
  return { seed: rec.seed, graph, rows, indexOfSys, happenings, startStep, endStep, open, unresolvedMinds, keyDrift, ref }
}
