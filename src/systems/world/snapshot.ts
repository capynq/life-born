import { SNAP, WORLD } from './config'
import type { Land } from './land'
import { frontRegions } from './wars'
import type { Snapshot, WorldState } from './types'

/* Look-back pictures (design 7). One snapshot packs, as bytes: the owner of every region (WORLD.regions), a mark nibble per region (front, plague, famine, devastated), the town count (two bytes) and three bytes per town or ruin (region; size code and flags; purpose and era). Stored as base64 text, so the save, the digest and the import carry them as they are. */
export const MARK = { front: 1, plague: 2, famine: 4, devast: 8 } as const
const FLAG = { capital: 1, ruin: 2 } as const
const R = WORLD.regions
const MARKS = R / 2
const HEAD = R + MARKS + 2
const CITY_BYTES = 3
const SIZE_STEPS = 3
const front = new Uint8Array(R)

const CHARS = Array.from({ length: 256 }, (_, i) => String.fromCharCode(i))

export function toBase64(bytes: Uint8Array): string {
  let bin = ''
  for (let i = 0; i < bytes.length; i++) {
    bin += CHARS[bytes[i]]
  }
  return btoa(bin)
}

export function fromBase64(text: string): Uint8Array {
  const bin = atob(text)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i)
  }
  return out
}

/* A town's size as one of 64 log steps: three steps a doubling, from about a thousand people to two billion. */
export function sizeCode(size: number): number {
  return Math.max(0, Math.min(63, Math.round(SIZE_STEPS * Math.log2(1 + size * 1000))))
}

export function sizeOfCode(code: number): number {
  return (Math.pow(2, code / SIZE_STEPS) - 1) / 1000
}

function marksOf(s: WorldState, land: Land, r: number, year: number): number {
  let m = front[r] === 1 ? MARK.front : 0
  if (s.sickAt[r] >= 0 && year - s.sickAt[r] < WORLD.sickYears) {
    m |= MARK.plague
  }
  if (s.hungerAt[r] >= 0 && s.fedAt[r] < 0) {
    m |= MARK.famine
  }
  if (s.devast[r] >= 0.25 && land.habitable[r] === 1) {
    m |= MARK.devast
  }
  return m
}

/* The packed picture of the world as it stands. */
export function packWorld(s: WorldState, land: Land, year: number): Uint8Array {
  frontRegions(s, land, front)
  const capitals = new Set<number>()
  for (const c of s.countries) {
    if (c.ended < 0 && c.capital >= 0) {
      capitals.add(c.capital)
    }
  }
  const out = new Uint8Array(HEAD + CITY_BYTES * s.cities.length)
  out.set(s.owner, 0)
  for (let r = 0; r < R; r += 2) {
    out[R + r / 2] = marksOf(s, land, r, year) | (marksOf(s, land, r + 1, year) << 4)
  }
  let o = HEAD
  for (const city of s.cities) {
    const dead = city.diedAt >= 0
    out[o++] = city.region
    out[o++] = (sizeCode(dead ? city.peak : city.size) << 2) | (capitals.has(city.id) && !dead ? FLAG.capital : 0) | (dead ? FLAG.ruin : 0)
    out[o++] = (city.purpose & 15) | ((city.eraNow & 15) << 4)
  }
  out[R + MARKS] = s.cities.length & 255
  out[R + MARKS + 1] = s.cities.length >> 8
  return out
}

/* A snapshot taken inside a tick, at a moment the state defines (an era change, a keyframe, the Fall, the end), so every schedule takes the same ones. Era pictures keep the newest eraSnaps; keyframes thin to every other one and double their spacing when full. */
export function takeSnapshot(s: WorldState, land: Land, kind: number, year: number): void {
  const snap: Snapshot = { year, kind, era: s.era, stage: s.stage, ticks: s.ticks, data: toBase64(packWorld(s, land, year)) }
  const book = s.snaps
  if (kind === SNAP.key) {
    book.keys.push(snap)
    book.lastKey = s.ticks
    if (book.keys.length > WORLD.keySnaps) {
      book.keys = book.keys.filter((_, i) => i % 2 === 0)
      book.every *= 2
    }
    return
  }
  book.era.push(snap)
  if (book.era.length > WORLD.eraSnaps) {
    book.era.shift()
  }
}

/* Every snapshot of a world in time order (ties: era pictures first). */
export function snapshotsOf(s: WorldState): Snapshot[] {
  return [...s.snaps.era, ...s.snaps.keys].sort((a, b) => a.year - b.year || a.ticks - b.ticks || a.kind - b.kind)
}

/* A decoded snapshot: what a viewer draws for a past year. */
export interface PastWorld {
  year: number
  era: number
  stage: number
  kind: number
  owner: Uint8Array
  marks: Uint8Array
  towns: { region: number; size: number; capital: boolean; ruin: boolean; purpose: number; era: number }[]
}

export function unpack(snap: Snapshot): PastWorld {
  const bytes = fromBase64(snap.data)
  const marks = new Uint8Array(R)
  for (let r = 0; r < R; r++) {
    marks[r] = (bytes[R + (r >> 1)] >> ((r & 1) * 4)) & 15
  }
  const count = bytes[R + MARKS] | (bytes[R + MARKS + 1] << 8)
  const towns: PastWorld['towns'] = []
  for (let i = 0; i < count; i++) {
    const o = HEAD + i * CITY_BYTES
    const f = bytes[o + 1]
    towns.push({ region: bytes[o], size: sizeOfCode(f >> 2), capital: (f & FLAG.capital) !== 0, ruin: (f & FLAG.ruin) !== 0, purpose: bytes[o + 2] & 15, era: bytes[o + 2] >> 4 })
  }
  return { year: snap.year, era: snap.era, stage: snap.stage, kind: snap.kind, owner: bytes.slice(0, R), marks, towns }
}

/* The latest snapshot at or before `year`, or undefined. */
export function snapshotAt(s: WorldState, year: number): Snapshot | undefined {
  let best: Snapshot | undefined
  for (const snap of snapshotsOf(s)) {
    if (snap.year <= year) {
      best = snap
    }
  }
  return best
}

export function snapshotBytes(s: WorldState): number {
  let n = 0
  for (const snap of [...s.snaps.era, ...s.snaps.keys]) {
    n += snap.data.length
  }
  return n
}

