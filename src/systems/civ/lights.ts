import { CIV, LIGHT_FLAG } from './config'
import type { LightGraph } from './graph'

const K = CIV.links

/* Settled lights as packed typed columns (design 3.2), keyed back to the graph by `light`. owner and slotOf are per graph light. A removal swaps the last row in, so iteration order is a function of the history, never of the grouping of calls. */
export class LightTable {
  readonly owner: Int32Array
  readonly slotOf: Int32Array
  readonly light: Int32Array
  readonly civ: Int32Array
  readonly share: Float64Array
  readonly stock: Float64Array
  readonly rich: Float64Array
  readonly since: Float64Array
  readonly seqKey: Uint32Array
  readonly flags: Uint8Array
  readonly links: Int32Array
  /* Per link entry (slot x K + k): the stock moved along it per year, the average of its last visits (trade.ts), positive away from this light. It follows its link: zero when the link points elsewhere. */
  readonly flow: Float64Array
  /* Per graph light, not per settled slot, so a swarm outlives its owner (design 11.2): the share of the star's light captured, and the year it was brought up to date (below 0: none begun). */
  readonly swarm: Float32Array
  readonly swarmAt: Float64Array
  count = 0
  linkCount = 0

  constructor(n: number) {
    this.owner = new Int32Array(n).fill(-1)
    this.slotOf = new Int32Array(n).fill(-1)
    this.light = new Int32Array(n)
    this.civ = new Int32Array(n)
    this.share = new Float64Array(n)
    this.stock = new Float64Array(n)
    this.rich = new Float64Array(n)
    this.since = new Float64Array(n)
    this.seqKey = new Uint32Array(n)
    this.flags = new Uint8Array(n)
    this.links = new Int32Array(n * K).fill(-1)
    this.flow = new Float64Array(n * K)
    this.swarm = new Float32Array(n)
    this.swarmAt = new Float64Array(n).fill(-1)
  }

  add(light: number, civ: number, year: number, seqKey: number, rich: number, stock: number, share: number): number {
    const s = this.count++
    this.owner[light] = civ
    this.slotOf[light] = s
    this.light[s] = light
    this.civ[s] = civ
    this.share[s] = share
    this.stock[s] = stock
    this.rich[s] = rich
    this.since[s] = year
    this.seqKey[s] = seqKey
    this.flags[s] = 0
    this.links.fill(-1, s * K, s * K + K)
    this.flow.fill(0, s * K, s * K + K)
    return s
  }

  remove(light: number): void {
    const s = this.slotOf[light]
    if (s < 0) {
      return
    }
    for (let k = 0; k < K; k++) {
      if (this.links[s * K + k] >= 0) {
        this.linkCount--
      }
    }
    const last = --this.count
    if (s !== last) {
      const moved = this.light[last]
      this.light[s] = moved
      this.civ[s] = this.civ[last]
      this.share[s] = this.share[last]
      this.stock[s] = this.stock[last]
      this.rich[s] = this.rich[last]
      this.since[s] = this.since[last]
      this.seqKey[s] = this.seqKey[last]
      this.flags[s] = this.flags[last]
      this.links.copyWithin(s * K, last * K, last * K + K)
      this.flow.copyWithin(s * K, last * K, last * K + K)
      this.slotOf[moved] = s
    }
    this.links.fill(-1, last * K, last * K + K)
    this.flow.fill(0, last * K, last * K + K)
    this.owner[light] = -1
    this.slotOf[light] = -1
  }

  setCiv(light: number, civ: number): void {
    const s = this.slotOf[light]
    this.owner[light] = civ
    this.civ[s] = civ
    this.flags[s] &= ~(LIGHT_FLAG.faction | LIGHT_FLAG.capital)
  }

  /* The slots of one civ's lights, in table order. */
  slotsOf(civ: number, out: number[] = []): number[] {
    out.length = 0
    for (let s = 0; s < this.count; s++) {
      if (this.civ[s] === civ) {
        out.push(s)
      }
    }
    return out
  }
}

export type Linkable = (a: number, b: number) => boolean

const heldLinks = new Int32Array(K)
const heldFlow = new Float64Array(K)

/* K nearest owned lights within reach that this light may trade with (its own civ, a trade partner or kin). A link to a light it already had keeps its flow whatever slot it moves to; a new link starts at zero. */
export function rebuildLinks(t: LightTable, g: LightGraph, light: number, ok: Linkable): void {
  const s = t.slotOf[light]
  if (s < 0) {
    return
  }
  const own = t.owner[light]
  for (let k = 0; k < K; k++) {
    heldLinks[k] = t.links[s * K + k]
    heldFlow[k] = t.flow[s * K + k]
  }
  let k = 0
  for (let e = g.nStart[light]; e < g.nStart[light + 1] && k < K; e++) {
    const j = g.nIdx[e]
    const o = t.owner[j]
    if (o >= 0 && ok(own, o)) {
      if (t.links[s * K + k] < 0) {
        t.linkCount++
      }
      const held = heldLinks.indexOf(j)
      t.flow[s * K + k] = held < 0 ? 0 : heldFlow[held]
      t.links[s * K + k] = j
      k++
    }
  }
  for (; k < K; k++) {
    if (t.links[s * K + k] >= 0) {
      t.linkCount--
    }
    t.links[s * K + k] = -1
    t.flow[s * K + k] = 0
  }
}

/* After a settle, loss or relabel of `light`: rebuild it and every owned light within its reach, the only lights whose nearest set can change. */
export function refreshAround(t: LightTable, g: LightGraph, light: number, ok: Linkable): void {
  rebuildLinks(t, g, light, ok)
  for (let e = g.nStart[light]; e < g.nStart[light + 1]; e++) {
    const j = g.nIdx[e]
    if (t.owner[j] >= 0) {
      rebuildLinks(t, g, j, ok)
    }
  }
}
