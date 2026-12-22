import type { WorldState } from '../../systems/world/types'

export const WORLDS_ID = 'worlds'
export const WORLDS_PASS_ID = 'worlds.pass'
/* Right after the civ pass (order 100), so a world reads the step's keys, hooks and tier changes. */
export const WORLDS_PASS_ORDER = 101
/* The background schedule (design 2.3): units a step (a world's next whole tick with the war ticks before it), round-robin over the worlds furthest behind the civ year, and land slices a step. */
export const WORLD_TICKS_PER_STEP = 4
export const LAND_SLICES_PER_STEP = 1
/* Each live record's land key is read again from the planet this often (design 3.1), on a phase from its civ id; a climate step or a wet or bare flip reads it at once. */
export const LAND_POLL_STEPS = 300
/* Ended worlds kept (design 7, LB-132 slice B): the oldest chain goes first (ended.ts). A cut-down record keeps its era book and is about 9 KB in a save, so the cap is 128 [t]. */
export const ENDED_WORLDS_KEPT = 128

/* The canonical land of a world (design 3.1, 3.4), as of its founding and then of each land row it has consumed: the system and slot, the class, wet and bare state and temperature bucket the globe inputs gave then, and whether the people live under the ice. The land is a pure function of it and is never saved; the page builds the same land from the same key. */
export interface LandKey {
  sysId: number
  slot: number
  seed: number
  cls: string
  wet: number
  bare: number
  tempK: number
  under: number
}

/* The first id of the records a resettled birth world gets (LB-133): a record's id is its civ id until its civ founds a second record on the world it lost and took back, whose id counts up from here (civ ids stay far below it). */
export const RECORD_ID_BASE = 1_000_000

/* One home world of a civ founded by minds (breakaways have no home world). `decided` is the civ's decided turning points as of the last row; `ended` the year of the ended row, -1 while the civ lives. The world's script queue holds the rows it has not consumed. */
export interface WorldRecord {
  civ: number
  /* The record's own id, the one `prev` names and a look-back asks for: absent means the civ id (a world's first record of that civ). A civ that lost its birth world and resettled it gets a fresh record on the world with a fresh id here, its civ unchanged, so the record before it stays ended. */
  rid?: number
  key: LandKey
  decided: number
  ended: number
  /* The id (`rid`, else the civ id) of the latest record that had ended on this world (system and slot) when this one was founded: the page walks the chain by it. Absent for a world's first people. */
  prev?: number
  /* Set once an ended world's last ruin has faded and it was cut down to its log and pictures (ended.ts). */
  compact?: true
  world: WorldState
}

/* `featureState.worlds`. `anchored` is set once the civ world was first read (an older save's live minds civs get their records then, at the load year); `seen` counts the civs already looked at for a home world. */
export interface WorldsState {
  anchored: boolean
  seen: number
  records: WorldRecord[]
  /* How many records a resettled birth world has been given so far (the next id is RECORD_ID_BASE + it). Absent in a state saved before it existed. */
  resettled?: number
}

/* The watched world (design 2.3): pacing data from the page's watchWorld message, never state. */
export interface WorldWatch {
  sysId: number
  slot: number
}
