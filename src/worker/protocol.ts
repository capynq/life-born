import type { HandPreview } from '../features/hand/preview'
import type { HandPower } from '../systems/hand'
import type { Command } from '../engine/commands'
import type { SimEvent } from '../engine/events'
import type { Snapshot } from '../engine/snapshot'
import type { Fate, FateEnd } from '../features/fate'
import type { FeedRecord } from './feed'

export type Epoch = 'singularity' | 'inflation' | 'cosmos'

export interface FrameData {
  time: number
  epochTime: number
  steps: number
  epoch: Epoch
  speed: number
  effectiveSpeed: number
  /* Years since the bang on the world clock: the civ loop's year once it runs, else the epoch clock, 0 before the bang. */
  worldYear: number
  /* The pace scale on today's 1x that the worker runs at now, eased; speed stays the player's multiplier. */
  paceScale: number
  dustCount: number
  dustCap: number
  /* Expanding box: side L in sim units, 0 when the box is off or not yet in the cosmos epoch; originX/Y is the low corner of the window. */
  period: number
  originX: number
  originY: number
  /* Hubble rate H(t) of the box, 0 when it is off; the page adds H dr to peculiar velocities when it tests binding. */
  hubble: number
  /* Scale factor a(t) of the box (1 at the bang, 1 when the box is off), from the universe's fate. */
  scale: number
  /* Set once a crunch or a rip has ended the universe: the sim no longer steps, and a save keeps it ended. */
  fateEnd: FateEnd | null
  count: number
  id: Uint32Array
  kind: Uint8Array
  x: Float64Array
  y: Float64Array
  vx: Float32Array
  vy: Float32Array
  radius: Float32Array
  mass: Float32Array
  flags: Uint8Array
  age: Float32Array
  life: Float32Array
  sysId: Int32Array
  sysMask: Uint32Array
  sysCut: Float32Array
  /* One bit per planet slot that has not formed yet, set only for hosts younger than the longest formation window. */
  sysForming: Uint16Array
  /* Metallicity Z/Z☉ of each body from the tracer, -1 when it is not known (the tracer is off). */
  z: Float32Array
  /* One bit per slot that never formed because its star was born too poor in metals (also set in the never byte of sysForming). */
  sysBarren: Uint8Array
  /* The impact traits of each host's slots (LB-65): bit s, slot s has its wet state flipped; bit 8 + s, its air is worn away. */
  sysTraits: Uint16Array
  /* The most an envelope planet of each host weighs, in Earths, 0 for no ceiling. */
  sysCeiling: Float32Array
  /* What the host of a released world weighed as it let it go, game mass, 0 where no record says. */
  originMass: Float32Array
  /* The last impact on a present world, packed (bin + 1) * 16 + tier4 * 8 + slot, 0 for none. */
  sysHit: Uint32Array
  /* The game time a host's system was born, -1 when its record has none: frame.age restarts on remnants. */
  sysBornAt: Float32Array
  rogueIdx: Uint8Array
  pairStage: Uint8Array
  pairMassA: Float32Array
  pairMassB: Float32Array
  pairSep: Float32Array
  /* 0 not a hole, 1 central hole below its target, 2 central hole at its cap, 3 non-central hole */
  holeState: Uint8Array
  /* LB-77: rotation at a reference (signed rad/s) and the age at it; a hole's signed Eddington ratio; 1 while a hole's jet is due. */
  rot: Float32Array
  rotAge: Float32Array
  feed: Float32Array
  holeJet: Uint8Array
  /* A white dwarf's or neutron star's progenitor mass in game units, 0 when it is not known. */
  progenitor: Float32Array
  halos: Float32Array
  /* One row per sim galaxy record (LB-62), GALAXY_COLUMNS floats each; decode with galaxyRowsOf. */
  galaxies: Float32Array
  /* One row per life entry of a host (LB-7), LIFE_COLUMNS doubles each; decode with lifeRowsOf. */
  lifeRows: Float64Array
  /* The civ tables (LB-9, features/civs/frame.ts): live civs, epitaphs, open asks, settled lights and probe marks, ships in flight and the launches of the last few game-s that have landed (the recent-launch log, systems/civ/launches.ts). */
  civRows: Float64Array
  civEpitaphs: Float64Array
  civAsks: Float64Array
  civLights: Float64Array
  civShips: Float64Array
  /* The swarm rows (W5, features/civs/swarmFrame.ts), SWARM_COLUMNS doubles each: sysId, host, swarm now, holding civ or -1, since. Empty when unchanged; civSwarmStamp moves when the table was rebuilt. */
  civSwarmStamp: number
  civSwarms: Float64Array
  /* LB-8's hand (features/hand/frame.ts): the spent and last-answer header, then the shield, mark and climate rows. */
  hand: Float64Array
  /* The acts (features/acts/frame.ts), read with actRowsOf. */
  acts: Float64Array
  /* The year a run goes on to, -1 with no run, and the year it began (worker/tempo.ts). worldYear >= runTo: it has arrived and holds. */
  runTo: number
  runFrom: number
  /* The world tables (LB-124 W3, features/worlds/frame.ts): rows per world record, the watched world's regions, countries, cities, wars and log, and the snapshots of a worldLookBack. A table is empty when unchanged; its stamp says whether it is new. */
  worldStamp: number
  worldRows: Float64Array
  worldDetailCiv: number
  worldDetailStamp: number
  worldRegions: Float64Array
  worldCountries: Float64Array
  worldCities: Float64Array
  worldWars: Float64Array
  worldLog: Float64Array
  worldSnapCiv: number
  worldSnapshots: Uint8Array
  /* The watched host's coming hits (LB-129, worker/impactTables.ts): the host the worker watches (-1 none), the stamp of its rows, the row count when the rows changed since the last frame (-1: keep the last), the rows themselves (IMPACT_COLUMNS doubles each, valid up to impactCount) and the key of the row the worker holds the world clock for (-1 none). */
  impactHost: number
  impactStamp: number
  impactCount: number
  impactRows: Float64Array
  impactHold: number
  /* The watched system's trips (LB-133 sysTrips, worker/sysTripsTables.ts): the system id the worker watches (-1 none), the stamp of its table, the row count when the table changed since the last frame (-1: keep the last) and the rows (TRIP_COLUMNS doubles each, valid up to tripCount). */
  tripHost: number
  tripStamp: number
  tripCount: number
  tripRows: Float64Array
  events: FeedRecord[]
}

export interface FrameStats {
  stepMs: number
  stepsThisTick: number
  gravityThreads?: number
  gravityPooled?: number
}

export interface WorldParams {
  scale: number
  voidContrast: number
}

export interface HostSaveState {
  jetLastAt: [number, number][]
}

export interface ResumeState {
  snapshot: Snapshot
  host: HostSaveState
}

export interface TakenSave {
  snapshot: Snapshot
  host: HostSaveState
  steps: number
  time: number
  epochTime: number
  worldYear: number
}

/* A save as the page gets it: the snapshot and the host state in one Blob (save/packed.ts). */
export interface WorkerSave extends Omit<TakenSave, 'snapshot' | 'host'> {
  packed: Blob
}

export type ToWorker =
  | { type: 'init'; seed: number; world?: WorldParams; threads?: number; spin?: number; fate?: Fate; resume?: ResumeState; autosaveMs?: number }
  | { type: 'command'; command: Command }
  | { type: 'setSpeed'; speed: number }
  | { type: 'setPace'; scale: number; player?: boolean; now?: boolean }
  | { type: 'recycle'; frame: FrameData }
  | { type: 'save' }
  | { type: 'autosave'; ms: number }
  | { type: 'handPreview'; seq: number; power: HandPower; hostId: number; sysId: number; slot: number; moon: number; arg?: number }
  /* Story's tempo (worker/tempo.ts): the ship's clock, and the run to a year. */
  | { type: 'rest'; on: boolean }
  | { type: 'runTo'; year: number | null; yearsPerSecond?: number; people?: { sysId: number; slot: number } }
  | { type: 'watchWorld'; world: { sysId: number; slot: number } | null }
  | { type: 'worldLookBack'; civ: number }
  | { type: 'watchImpacts'; hostId: number | null; slot: number | null; armed: boolean }
  | { type: 'watchTrips'; sysId: number | null }

export type FromWorker =
  | { type: 'ready'; seed: number; resumed: boolean }
  | { type: 'frame'; frame: FrameData; events: SimEvent[]; stats: FrameStats }
  | { type: 'saved'; save: WorkerSave }
  | { type: 'resumeFailed'; reason: string }
  | { type: 'handPreview'; preview: HandPreview }
  | { type: 'fault'; where: 'sim'; kind?: import('./fault').FaultKind; message: string; stack: string }

export function frameTransferables(frame: FrameData): ArrayBuffer[] {
  const views: ArrayBufferView[] = [
    frame.id,
    frame.kind,
    frame.x,
    frame.y,
    frame.vx,
    frame.vy,
    frame.radius,
    frame.mass,
    frame.flags,
    frame.age,
    frame.life,
    frame.sysId,
    frame.sysMask,
    frame.sysCut,
    frame.sysForming,
    frame.z,
    frame.sysBarren,
    frame.sysTraits,
    frame.sysCeiling,
    frame.originMass,
    frame.sysHit,
    frame.sysBornAt,
    frame.rogueIdx,
    frame.pairStage,
    frame.pairMassA,
    frame.pairMassB,
    frame.pairSep,
    frame.holeState,
    frame.rot,
    frame.rotAge,
    frame.feed,
    frame.holeJet,
    frame.progenitor,
    frame.halos,
    frame.galaxies,
    frame.lifeRows,
    frame.civRows,
    frame.civEpitaphs,
    frame.civAsks,
    frame.civLights,
    frame.civShips,
    frame.civSwarms,
    frame.hand,
    frame.acts,
    frame.worldRows,
    frame.worldRegions,
    frame.worldCountries,
    frame.worldCities,
    frame.worldWars,
    frame.worldLog,
    frame.worldSnapshots,
    frame.impactRows,
    frame.tripRows,
  ]
  const buffers = new Set<ArrayBuffer>()
  for (const view of views) {
    buffers.add(view.buffer as ArrayBuffer)
  }
  return Array.from(buffers)
}
