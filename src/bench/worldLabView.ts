import { NONE, SNAP, WORLD } from '../systems/world/config'
import type { Land } from '../systems/world/land'
import { MARK, snapshotsOf, unpack, type PastWorld } from '../systems/world/snapshot'
import type { Country, War, WorldState } from '../systems/world/types'
import { frontRegions } from '../systems/world/wars'

/* What the lab globe draws, from the live model or from a look-back snapshot: per region the owner, the union member line, how fresh a join or a conquest is, and the plague and famine stains; the towns; the wars; and after a Fall the old borders fading out. Built fresh each frame; it never writes the model. */
export interface ViewTown {
  id: number
  region: number
  size: number
  purpose: number
  ruin: boolean
  capital: boolean
  country: number
  era: number
  cause: number
  diedAt: number
}

export interface WorldView {
  past: boolean
  year: number
  era: number
  stage: number
  tickYears: number
  owner: Uint8Array
  member: Uint8Array
  devast: Float32Array
  /* 0..1: how fresh a union join, a conquest or a rising country is (1 = this tick). */
  joined: Float32Array
  taken: Float32Array
  rising: Float32Array
  front: Uint8Array
  /* 0..1 stains: 1 while sick or starving, fading as the region heals. */
  plague: Float32Array
  famine: Float32Array
  /* 0..1: how far the fields have greened again after a famine. */
  regrow: Float32Array
  towns: ViewTown[]
  countries: Country[]
  wars: War[]
  /* After a Fall: the borders before it and 1 fading to 0 as they dissolve. */
  oldOwner: Uint8Array | null
  oldFade: number
}

const R = WORLD.regions

function blank(): WorldView {
  return { past: false, year: 0, era: 0, stage: 0, tickYears: 1, owner: new Uint8Array(R).fill(NONE), member: new Uint8Array(R).fill(NONE), devast: new Float32Array(R), joined: new Float32Array(R), taken: new Float32Array(R), rising: new Float32Array(R), front: new Uint8Array(R), plague: new Float32Array(R), famine: new Float32Array(R), regrow: new Float32Array(R), towns: [], countries: [], wars: [], oldOwner: null, oldFade: 0 }
}

const live = blank()
const past = blank()

/* How long a fresh mark lasts on the globe, in world years: two ticks of the running grid, and at least `floor` years. */
export function freshYears(tickYears: number, floor: number): number {
  return Math.max(floor, 2 * tickYears)
}

function fade(age: number, span: number): number {
  return age < 0 ? 0 : age >= span ? 0 : 1 - age / span
}

/* The old borders dissolve through the dark years after a Fall. */
export const DISSOLVE_YEARS = WORLD.darkYears

export function liveView(s: WorldState, land: Land, year: number): WorldView {
  const v = live
  v.past = false
  v.year = year
  v.era = s.era
  v.stage = s.stage
  v.tickYears = Math.max(1, s.evNext >= 0 ? s.evStep : s.gridStep)
  const fresh = freshYears(v.tickYears, 10)
  v.owner.set(s.owner)
  v.member.set(s.member)
  frontRegions(s, land, v.front)
  for (let r = 0; r < R; r++) {
    v.devast[r] = s.devast[r]
    v.joined[r] = s.joinedAt[r] >= 0 ? fade(year - s.joinedAt[r], fresh * 3) : 0
    v.taken[r] = s.takenAt[r] >= 0 ? fade(year - s.takenAt[r], fresh) : 0
    const o = s.owner[r]
    v.rising[r] = o !== NONE ? fade(year - s.countries[o].founded, fresh * 2) : 0
    const sick = s.sickAt[r]
    v.plague[r] = sick < 0 ? 0 : year - sick < WORLD.sickYears ? 1 : fade(year - sick - WORLD.sickYears, 2 * WORLD.scarYears) * 0.45
    const hunger = s.hungerAt[r]
    const fed = s.fedAt[r]
    v.famine[r] = hunger < 0 ? 0 : fed < 0 ? 1 : fade(year - fed, 2 * WORLD.scarYears) * 0.6
    v.regrow[r] = hunger >= 0 && fed >= 0 ? Math.min(1, (year - fed) / (2 * WORLD.scarYears)) : 0
  }
  const capitals = new Set(s.countries.filter((c) => c.ended < 0 && c.capital >= 0).map((c) => c.capital))
  v.towns = s.cities.map((c) => ({ id: c.id, region: c.region, size: c.diedAt >= 0 ? c.peak : c.size, purpose: c.purpose, ruin: c.diedAt >= 0, capital: capitals.has(c.id), country: c.country, era: c.eraNow, cause: c.cause, diedAt: c.diedAt }))
  v.countries = s.countries
  v.wars = s.wars
  v.oldOwner = null
  v.oldFade = 0
  if (s.fallAt >= 0 && year - s.fallAt < DISSOLVE_YEARS) {
    const before = s.snaps.era.filter((p) => p.kind === SNAP.fall && p.year === s.fallAt).at(-1)
    if (before !== undefined) {
      v.oldOwner = unpack(before).owner
      v.oldFade = 1 - (year - s.fallAt) / DISSOLVE_YEARS
    }
  }
  return v
}

/* The picture of a past year from its snapshot: borders, fronts, stains and towns as they stood. */
export function pastView(s: WorldState, snap: PastWorld): WorldView {
  const v = past
  v.past = true
  v.year = snap.year
  v.era = snap.era
  v.stage = snap.stage
  v.tickYears = 1
  v.owner.set(snap.owner)
  v.member.fill(NONE)
  v.joined.fill(0)
  v.taken.fill(0)
  v.rising.fill(0)
  v.regrow.fill(0)
  for (let r = 0; r < R; r++) {
    const m = snap.marks[r]
    v.front[r] = m & MARK.front ? 1 : 0
    v.plague[r] = m & MARK.plague ? 1 : 0
    v.famine[r] = m & MARK.famine ? 1 : 0
    v.devast[r] = m & MARK.devast ? 0.5 : 0
  }
  v.towns = snap.towns.map((t, i) => ({ id: i, region: t.region, size: t.size, purpose: t.purpose, ruin: t.ruin, capital: t.capital, country: t.ruin ? NONE : snap.owner[t.region], era: t.era, cause: 0, diedAt: t.ruin ? snap.year : -1 }))
  v.countries = s.countries
  v.wars = []
  v.oldOwner = null
  v.oldFade = 0
  return v
}

/* The snapshots of a world in time order, decoded on demand. */
export function pastList(s: WorldState): { year: number; era: number; kind: number; index: number }[] {
  return snapshotsOf(s).map((p, index) => ({ year: p.year, era: p.era, kind: p.kind, index }))
}

export function pastAt(s: WorldState, index: number): PastWorld | undefined {
  const list = snapshotsOf(s)
  const snap = list[Math.max(0, Math.min(list.length - 1, index))]
  return snap === undefined ? undefined : unpack(snap)
}
