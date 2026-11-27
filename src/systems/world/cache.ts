import { WORLD } from './config'
import type { Land } from './land'
import type { City } from './types'

/* A world's derived state: memos and counters that are pure functions of the world (and its land) whenever they are read. It lives on the world as a non-enumerable field, so it is never exported, saved or digested; every created or imported world gets a fresh one, and it dies with its world. Worlds ticked in turn never share it, so interleaving cannot thrash it. */
export interface WorldCache {
  /* Bumped by every write to an owner or to the set of living countries. */
  stamp: number
  bordersLand: Land | null
  bordersEra: number
  bordersStamp: number
  bordersN: number
  /* Border length between living countries by slot (borders.ts), and each slot's country id. */
  pairLen: Float64Array
  ids: Int16Array
  famineLand: Land | null
  famineStart: number
  famineN: number
  farmed: Uint8Array
  risk: Uint8Array
  /* Every country before this index has ended (countries never live again). */
  firstAlive: number
  /* Every habitable region of settledLand is settled to at least settledMin; settledVer is bumped by every write to the settled set. */
  settledLand: Land | null
  settledMin: number
  settledVer: number
  /* No farmed region was left unowned on claimLand at this owner stamp and settled version (claim then has nothing to do). */
  claimLand: Land | null
  claimStamp: number
  claimVer: number
  /* The living count at an owner stamp. */
  aliveStamp: number
  aliveN: number
  /* Regions with a union member line, or -1 before the first count. */
  members: number
  /* city id -> index in `cityList` (the city array it was built for, up to `cityLen`). */
  cityList: City[] | null
  cityLen: number
  cityIdx: Int32Array
  /* hash32(seed, hash32(civ, region)): the per-region part of a keyed draw (state.ts regionDraw). */
  drawKeys: Uint32Array | null
  /* No region is harmed by plague or famine from harmUntil on (growth.ts); harmDirty is set by every write to the sick, hunger or fed years. */
  harmUntil: number
  harmDirty: boolean
  /* The live cities in city order, as of cityVer (bumped by every founding and every ruin). */
  cityVer: number
  liveVer: number
  live: City[]
}

const SLOTS = WORLD.countriesAlive

export function newCache(): WorldCache {
  return {
    stamp: 0,
    bordersLand: null,
    bordersEra: -1,
    bordersStamp: -1,
    bordersN: 0,
    pairLen: new Float64Array(SLOTS * SLOTS),
    ids: new Int16Array(SLOTS),
    famineLand: null,
    famineStart: -1,
    famineN: 0,
    farmed: new Uint8Array(WORLD.regions),
    risk: new Uint8Array(WORLD.regions),
    firstAlive: 0,
    settledLand: null,
    settledMin: 0,
    settledVer: 0,
    claimLand: null,
    claimStamp: -1,
    claimVer: -1,
    aliveStamp: -1,
    aliveN: 0,
    members: -1,
    cityList: null,
    cityLen: 0,
    cityIdx: new Int32Array(256),
    drawKeys: null,
    harmUntil: -Infinity,
    harmDirty: true,
    cityVer: 0,
    liveVer: -1,
    live: [],
  }
}
