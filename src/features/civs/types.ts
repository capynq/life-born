import type { CivWorld } from '../../systems/civ'

export const CIVS_ID = 'civs'
export const CIV_PASS_ID = 'civs.pass'
/* After every other post system (the highest before it is 70), so the pass sees the step's life, galaxy and host events. */
export const CIV_PASS_ORDER = 100
/* The sim light graph is re-read from the bodies every REFRESH_STEPS landing steps (10 game-s, about 28 Myr): new and closed lights, positions, galaxy keys, neighbour lists. A hop at 0.01 c takes about 3 steps, so ships fly on a graph that holds still. */
export const REFRESH_STEPS = 300
/* A22: a home's habitable end 100 Myr ahead, in game-s (2.78 Myr per game-s). */
export const WARN_SECONDS = 36

/* `featureState.civs`. The world is the pure model's (src/systems/civ); its class rows (KeyHeap, LightTable) lose their prototypes in a snapshot and get them back on the first read after a restore (state.ts). Per graph light, beside the model's graph columns: the host body id (-1 once the host is gone), whether the light closed for good, and whether the last refresh linked it (the neighbour lists are rebuilt over that set after a restore, so a host lost or a light added between refreshes changes nothing until the next one). `runs` counts minds arrivals per world (`sysId:slot`), the model's continuous-run number. */
export interface CivState {
  origin: number
  world: CivWorld | null
  host: Int32Array
  closed: Uint8Array
  linked: Uint8Array
  /* Hosts an older save brought with no life yet (before RULES 11): life back-fills them silently, so a refresh founds their minds worlds once their entries appear. */
  lifeWait: number[]
  runs: Record<string, number>
}

export interface CivEventBase {
  civ: number
  year: number
}

declare module '../../engine/events' {
  interface EventMap {
    civFounded: CivEventBase & { parent: number; sysId: number; slot: number }
    civStage: CivEventBase & { stage: number }
    civPattern: CivEventBase & { pattern: number; phase: 'start' | 'phase' | 'end' }
    civTurn: CivEventBase & { tp: number; option: number }
    civAsk: CivEventBase & { tp: number; deadline: number }
    civContact: CivEventBase & { other: number }
    civSplit: CivEventBase & { child: number }
    civEnded: CivEventBase & { cause: number }
    civSwarmHalf: CivEventBase & { sysId: number; host: number }
  }
}

declare module '../../engine/commands' {
  interface CommandMap {
    civWatch: { sysId: number; slot: number; on: boolean }
    civChoice: { civ: number; tp: number; option: number }
  }
}
