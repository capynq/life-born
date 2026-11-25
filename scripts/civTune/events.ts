import { mkdirSync, writeFileSync } from 'node:fs'
import { stepOfYear } from '../../src/engine/civClock'
import { PATTERNS } from '../../src/systems/civ/patterns'
import type { CivWorld } from '../../src/systems/civ/types'
import { replay, type Tap } from './replay'
import { STEPS_PER_SEC, type Timeline } from './timeline'

/* The C2m event file: one JSON line per change, in replay order. `t` is epoch game-s, `year` the model year; light rows carry the sysId and the host body id (the C2m mock draws by body id). `owner` rows are the map's truth (a diff of the owner table after every replay chunk, so homes taken at the leap, zoo takeovers and releases at an ending are in); the model's own events (settle, abandon, flip, relabel) ride along for context. Hues: 8 slots, a breakaway never on its parent's. */

const HUES = 8

interface Row {
  t: number
  year: number
  kind: string
  civ: number
  [field: string]: number | string | number[]
}

function hueOf(w: CivWorld, hues: Map<number, number>, civ: number): number {
  if (civ < 0) {
    return -1
  }
  let hue = hues.get(civ)
  if (hue === undefined) {
    const parent = w.civs[civ]?.parent ?? -1
    hue = (civ * 5) % HUES
    if (parent >= 0 && hueOf(w, hues, parent) === hue) {
      hue = (hue + 3) % HUES
    }
    hues.set(civ, hue)
  }
  return hue
}

export function writeEvents(tl: Timeline, salt: number, dir: string, header: Record<string, unknown>): { path: string; rows: number; ownerCheck: boolean } {
  const rows: Row[] = []
  const hues = new Map<number, number>()
  let world: CivWorld | null = null
  const light = (i: number): Record<string, number> => (i >= 0 && i < tl.rows.length ? { sys: tl.rows[i].sys, body: tl.rows[i].bodyLast, bodyFirst: tl.rows[i].bodyFirst } : {})
  const tap: Tap = (kind, civ, year, a, b) => {
    const w = world
    if (w === null) {
      return
    }
    const base = { t: stepOfYear(year) / STEPS_PER_SEC, year, kind: kind as string, civ, hue: hueOf(w, hues, civ) }
    switch (kind) {
      case 'owner':
        rows.push({ ...base, ...light(a), from: b })
        return
      case 'settle':
      case 'abandon':
        rows.push({ ...base, ...light(a) })
        return
      case 'flip':
      case 'relabel':
        rows.push({ ...base, ...light(a), to: b })
        return
      case 'patternStart':
      case 'patternPhase':
      case 'patternEnd':
        rows.push({ ...base, pattern: PATTERNS[a].name, star: PATTERNS[a].home ? 0 : 1 })
        return
      case 'found': {
        const civRow = w.civs[civ]
        rows.push({ ...base, breakaway: a, parent: civRow.parent, ...light(civRow.home), slot: civRow.slot, ice: civRow.ice })
        return
      }
      case 'stage':
        rows.push({ ...base, stage: a })
        return
      case 'split':
        rows.push({ ...base, child: a, lights: b })
        return
      case 'contact':
        rows.push({ ...base, other: a })
        return
      case 'tpOpen':
      case 'tpDecide':
        rows.push({ ...base, tp: a, option: kind === 'tpDecide' ? b : -1 })
        return
      case 'ended':
        rows.push({ ...base, cause: a, tps: w.civs[civ].tpCount })
        return
      default:
        rows.push({ ...base, a, b })
    }
  }
  const run = replay(tl, salt, tap, (w) => {
    world = w
  }).world
  const folded = new Int32Array(tl.graph.n).fill(-1)
  for (const r of rows) {
    if (r.kind === 'owner') {
      folded[tl.indexOfSys.get(r.sys as number)!] = r.civ
    }
  }
  const owner = run.lights.owner
  let ownerCheck = true
  for (let i = 0; i < owner.length; i++) {
    ownerCheck &&= owner[i] === folded[i]
  }
  mkdirSync(dir, { recursive: true })
  const path = `${dir}/civ-events-seed${tl.seed}.jsonl`
  const meta = { kind: 'meta', seed: tl.seed, salt, ref: tl.ref, lights: tl.graph.n, hues: HUES, ...header }
  writeFileSync(path, [JSON.stringify(meta), ...rows.map((r) => JSON.stringify(r))].join('\n') + '\n')
  return { path, rows: rows.length, ownerCheck }
}
