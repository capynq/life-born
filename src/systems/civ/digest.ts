import { CIV } from './config'
import type { CivWorld } from './types'

const SWARM_MARK = 1e9
const FNV_PRIME = 0x01000193
const LANES = [0x811c9dc5, 0x2545f491] as const

function fold(hash: number, bytes: Uint8Array): number {
  let h = hash
  for (let i = 0; i < bytes.length; i++) {
    h ^= bytes[i]
    h = Math.imul(h, FNV_PRIME)
  }
  return h >>> 0
}

/* Every number of the model state, in a canonical order: scalars, civs (fields by name), lights by graph index (with each link's trade flow; each with its swarm once begun, derelict or held), ships bound, the heap sorted by (year, prio, seq), pending births, pairs by key, the relabel queue, probe marks and visits by maker. Left out: watch, asks and the command queue, so watching an unanswered civ cannot move the digest. */
export function civNumbers(w: CivWorld): number[] {
  const out: number[] = [w.step, w.civYear, w.nextCivId, w.seq, w.lightSeq, w.halted ? 1 : 0, w.live.length, ...w.live]
  for (const civ of w.civs) {
    const record = civ as unknown as Record<string, number | number[]>
    for (const key of Object.keys(record).sort()) {
      const value = record[key]
      if (typeof value === 'number') {
        out.push(value)
      } else {
        out.push(value.length, ...value)
      }
    }
  }
  const t = w.lights
  for (let light = 0; light < w.graph.n; light++) {
    const s = t.slotOf[light]
    if (s >= 0) {
      out.push(light, t.civ[s], t.share[s], t.stock[s], t.rich[s], t.since[s], t.seqKey[s], t.flags[s])
      for (let k = 0; k < CIV.links; k++) {
        out.push(t.links[s * CIV.links + k], t.flow[s * CIV.links + k])
      }
    }
    if (w.inbound[light] >= 0) {
      out.push(-light - 1, w.inbound[light])
    }
    if (t.swarmAt[light] >= 0) {
      out.push(-SWARM_MARK - light, t.swarm[light], t.swarmAt[light])
    }
  }
  out.push(t.count, t.linkCount)
  for (const row of w.heap.sorted()) {
    out.push(...row)
  }
  w.births.forEach((birth, i) => {
    if (birth !== null) {
      out.push(i, birth.kind, birth.home, birth.slot, birth.run, birth.ice, birth.parent, birth.cluster.length, ...birth.cluster)
    }
  })
  for (const [key, value] of [...w.pairs].sort((a, b) => a[0] - b[0])) {
    out.push(key, value)
  }
  out.push(...w.relabel.slice(w.relabelHead))
  for (const [maker, lights] of [...w.marks].sort((a, b) => a[0] - b[0])) {
    out.push(maker, lights.length, ...lights)
  }
  for (const [maker, seen] of [...w.visited].sort((a, b) => a[0] - b[0])) {
    out.push(maker, seen.size, ...[...seen].sort((a, b) => a - b))
  }
  return out
}

/* Two FNV-1a lanes over the numbers as float64 bytes. */
export function numbersDigest(numbers: readonly number[]): string {
  const bytes = new Uint8Array(Float64Array.from(numbers).buffer)
  return LANES.map((seed) => fold(seed, bytes).toString(16).padStart(8, '0')).join('')
}

export function civDigest(w: CivWorld): string {
  return numbersDigest(civNumbers(w))
}
