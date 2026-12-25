import type { KeyHeap } from './heap'
import type { LightGraph } from './graph'
import type { LightTable } from './lights'

/* One civilisation. Plain numbers only, so the digest can fold every field. Light fields are graph indices. */
export interface Civ {
  id: number
  parent: number
  home: number
  slot: number
  run: number
  ice: number
  galaxy: number
  /* The galaxy key it was born in, which a merger never rewrites: the page deals the people's map colour from it. */
  birthGalaxy: number
  born: number
  stage: number
  stageYear: number
  /* Home stages: progress years needed and banked, the year banked to, the growth multiplier, the token of the live STAGE key. */
  need: number
  banked: number
  bankedAt: number
  growth: number
  stageToken: number
  K: number
  P: number
  R: number
  T: number
  C: number
  /* Home cover damage, healing from damageAt. */
  damage: number
  damageAt: number
  varsAt: number
  pattern: number
  phase: number
  patternStart: number
  patternEnd: number
  patternToken: number
  drive: number
  caution: number
  tpCount: number
  /* Per turning point: 0 none, 1 triggered, 2 open, 3 decided; the open year; the outcome; the cause (brink) or the other civ (contact). */
  tpState: number[]
  tpOpen: number[]
  tpOutcome: number[]
  tpCause: number[]
  capital: number
  lights: number
  peak: number
  carry: number
  lastTier: number
  tierPhase: number
  kLowSince: number
  pLowSince: number
  shortSince: number
  endured: number
  flowMul: number
  useMul: number
  seekRich: number
  take: number
  tradeCut: number
  lostHosts: number
  lostConflict: number
  accN: number
  accStock: number
  accShort: number
  accLinks: number
  dusk: number
  ended: number
  cause: number
  joined: number
  /* Probes (design 2.5b): Voyagers sent (0 or 1), replicators started (0 or 1), replicator marks made, probes in flight. */
  voyaged: number
  replicating: number
  probeMarks: number
  probeFlight: number
  /* The home world's ring (design 11.3): its value at ringAt, banked at every change of stage or pattern; ring.ts reads it as a closed form. */
  ring: number
  ringAt: number
  /* The seat world (P2a, design 2026-11-26-powers 2.4), absent until the civ first loses one: a graph light and a planet slot, the light -1 while seatless. */
  seatLight?: number
  seatSlot?: number
  /* A lost world waiting for its civ to return; lostAt -1 after the return. */
  lostLight?: number
  lostSlot?: number
  lostAt?: number
}

/* A founding waiting for its key: kind 0 minds (home light and slot), kind 1 breakaway (parent, capital and the cluster). */
export interface Birth {
  kind: number
  home: number
  slot: number
  run: number
  ice: number
  parent: number
  cluster: number[]
}

export interface Ask {
  civ: number
  tp: number
  opened: number
  deadline: number
}

export type CivEventKind =
  | 'found'
  | 'stage'
  | 'patternStart'
  | 'patternPhase'
  | 'patternEnd'
  | 'tpOpen'
  | 'tpDecide'
  | 'settle'
  | 'abandon'
  | 'relabel'
  | 'flip'
  | 'split'
  | 'contact'
  | 'ended'
  | 'guard'
  | 'probeLaunch'
  | 'probeMark'
  | 'probeFade'
  | 'seat'
  | 'resettle'
  | 'swarmHalf'

export type CivSink = (kind: CivEventKind, civ: number, year: number, a: number, b: number) => void

/* A reader called after every key and every command has run, with that year (world-sim design 2.4): a world model copies the variables it reads from here. It must only read. `civ` names the civ a key belonged to; absent (or -1) when any civ may have changed. */
export type CivScript = (w: CivWorld, year: number, civ?: number) => void

export interface CivCommand {
  type: 'civChoice' | 'civWatch' | 'civMayAsk'
  civ?: number
  tp?: number
  option?: number
  sysId?: number
  slot?: number
  on?: boolean
}

export interface CivWorld {
  seed: number
  graph: LightGraph
  /* The next step pass to run, and the next year whose keys run. */
  step: number
  civYear: number
  nextCivId: number
  seq: number
  lightSeq: number
  heap: KeyHeap
  civs: Civ[]
  live: number[]
  lights: LightTable
  /* The civ whose ship is bound for each graph light, or -1. */
  inbound: Int32Array
  births: (Birth | null)[]
  pairs: Map<number, number>
  relabel: number[]
  relabelHead: number
  /* Probe marks per maker (graph lights, in mark order) and every light a maker has marked or aimed at. */
  marks: Map<number, number[]>
  visited: Map<number, Set<number>>
  halted: boolean
  /* Outside the model state and the digest: inputs, ask rows and the event sink. */
  watch: Set<string>
  askers?: Map<number, number>
  asks: Ask[]
  commands: { year: number; order: number; command: CivCommand }[]
  commandOrder: number
  sink: CivSink | null
  script?: CivScript | null
}
