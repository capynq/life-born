import type { Region } from '../../engine/region'
import type { CivScript, CivSink, CivWorld } from '../../systems/civ'
import { CIV } from '../../systems/civ/config'
import { KeyHeap, widenHeap } from '../../systems/civ/heap'
import { LightTable } from '../../systems/civ/lights'
import { hide, linkNeighbours } from './graph'
import { CIVS_ID, type CivState } from './types'

const MIN_CAP = 256
const K = CIV.links

interface Live {
  indexOf: Map<number, number>
}

const lives = new WeakMap<CivState, Live>()
const sinks = new WeakMap<Region, CivSink>()
const scripts = new WeakMap<Region, (w: CivWorld) => CivScript>()

export function freshCivState(): CivState {
  return { origin: -1, world: null, host: new Int32Array(0), closed: new Uint8Array(0), linked: new Uint8Array(0), lifeWait: [], runs: {} }
}

export function civStateOf(region: Region): CivState {
  return region.state<CivState>(CIVS_ID, freshCivState)
}

export function setCivSink(region: Region, sink: CivSink): void {
  sinks.set(region, sink)
}

/* The world model's key script reader (world-sim design 2.4): made for each civ world on its first read (a new world or a restored one) and put on it beside the sink. */
export function setCivScript(region: Region, make: (w: CivWorld) => CivScript): void {
  scripts.set(region, make)
  const state = civStateOf(region)
  if (state.world !== null && lives.has(state)) {
    hide(state.world, 'script', make(state.world))
  }
}

/* The lights whose host is still in the universe: the ones the neighbour lists cover. */
export function listedOf(state: CivState, n: number): Uint8Array {
  const listed = new Uint8Array(n)
  for (let i = 0; i < n; i++) {
    listed[i] = state.host[i] >= 0 ? 1 : 0
  }
  return listed
}

/* The first read after a restore (a snapshot is a structured clone): the heap and the light table get their prototypes back, the neighbour columns are rebuilt from the saved inputs, and the sink and the key script (when a worlds feature set one) are put back, all non-enumerable so the next snapshot skips them. */
function hydrate(region: Region, state: CivState): Live {
  const w = state.world
  const indexOf = new Map<number, number>()
  if (w !== null) {
    if (!(w.heap instanceof KeyHeap)) {
      Object.setPrototypeOf(w.heap, KeyHeap.prototype)
    }
    if (w.heap.stride === undefined) {
      widenHeap(w.heap)
    }
    if (!(w.lights instanceof LightTable)) {
      Object.setPrototypeOf(w.lights, LightTable.prototype)
    }
    if (w.lights.swarm === undefined) {
      Object.assign(w.lights, { swarm: new Float32Array(w.lights.owner.length), swarmAt: new Float64Array(w.lights.owner.length).fill(-1) })
      for (const civ of w.civs) {
        civ.ring ??= 0
        civ.ringAt ??= w.civYear
      }
    }
    if (w.lights.flow === undefined) {
      Object.assign(w.lights, { flow: new Float64Array(w.lights.links.length) })
    }
    if (w.graph.nStart === undefined) {
      state.linked ??= listedOf(state, w.graph.n)
      linkNeighbours(w.graph, state.linked)
    }
    hide(w, 'sink', sinks.get(region) ?? null)
    for (let i = 0; i < w.graph.n; i++) {
      indexOf.set(w.graph.sys[i], i)
    }
  }
  const live = { indexOf }
  lives.set(state, live)
  const make = scripts.get(region)
  if (w !== null && make !== undefined) {
    hide(w, 'script', make(w))
  }
  return live
}

function liveOf(region: Region, state: CivState): Live {
  return lives.get(state) ?? hydrate(region, state)
}

export function civWorldOf(region: Region): CivWorld | null {
  const state = civStateOf(region)
  if (state.world === null) {
    return null
  }
  liveOf(region, state)
  return state.world
}

export function setWorld(region: Region, state: CivState, world: CivWorld): void {
  state.world = world
  lives.delete(state)
  liveOf(region, state)
}

export function indexOfSys(region: Region, state: CivState, sysId: number): number {
  return liveOf(region, state).indexOf.get(sysId) ?? -1
}

function grown<T extends Float64Array | Int32Array | Uint8Array | Uint32Array>(from: T, cap: number, fill: number): T {
  const ctor = from.constructor as new (length: number) => T
  const out = new ctor(cap)
  out.fill(fill)
  out.set(from.subarray(0, Math.min(from.length, cap)))
  return out
}

function grownTable(t: LightTable, cap: number): LightTable {
  const out = new LightTable(cap)
  out.owner.set(t.owner)
  out.slotOf.set(t.slotOf)
  out.light.set(t.light)
  out.civ.set(t.civ)
  out.share.set(t.share)
  out.stock.set(t.stock)
  out.rich.set(t.rich)
  out.since.set(t.since)
  out.seqKey.set(t.seqKey)
  out.flags.set(t.flags)
  out.links.set(t.links.subarray(0, t.links.length))
  out.flow.set(t.flow)
  out.swarm.set(t.swarm)
  out.swarmAt.set(t.swarmAt)
  out.count = t.count
  out.linkCount = t.linkCount
  return out
}

/* Room for n graph lights: every per-light column of the graph, the light table, the ships bound and the host book grow together to the next power of two. */
export function ensureRoom(state: CivState, w: CivWorld, n: number): void {
  const cap = w.graph.x.length
  if (n <= cap) {
    return
  }
  let next = Math.max(MIN_CAP, cap)
  while (next < n) {
    next *= 2
  }
  const g = w.graph
  g.x = grown(g.x, next, 0)
  g.y = grown(g.y, next, 0)
  g.rich = grown(g.rich, next, 0)
  g.galaxy = grown(g.galaxy, next, 0)
  g.sys = grown(g.sys, next, -1)
  g.open = grown(g.open, next, 0)
  hide(g, 'richW', grown(g.richW, next, 0))
  hide(g, 'rich3', grown(g.rich3, next, 0))
  const last = g.nStart[g.n]
  hide(g, 'nStart', grown(g.nStart, next + 1, last))
  w.lights = grownTable(w.lights, next)
  w.inbound = grown(w.inbound, next, -1)
  state.host = grown(state.host, next, -1)
  state.closed = grown(state.closed, next, 0)
  if (w.lights.links.length !== next * K) {
    throw new Error('civ light table did not grow')
  }
}

/* A new graph light for a system: its place, richness and host, closed to settling (its galaxy key is its own) until a refresh opens it. */
export function addLight(region: Region, state: CivState, w: CivWorld, sysId: number, hostId: number, x: number, y: number, rich: number): number {
  const g = w.graph
  ensureRoom(state, w, g.n + 1)
  const j = g.n
  g.n++
  g.sys[j] = sysId
  g.x[j] = x
  g.y[j] = y
  g.rich[j] = rich
  g.galaxy[j] = -2 - j
  g.open[j] = 0
  g.richW[j] = Math.pow(rich, CIV.richPow)
  g.rich3[j] = rich * rich * rich
  g.nStart[j + 1] = g.nStart[j]
  state.host[j] = hostId
  state.closed[j] = 0
  liveOf(region, state).indexOf.set(sysId, j)
  return j
}
