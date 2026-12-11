import { NO_CITY, SNAP, WORLD } from './config'
import type { Land } from './land'
import { cityById } from './state'
import { frontRegions } from './wars'
import type { City, Snapshot, WorldState } from './types'

/* Look-back pictures (design 7). One snapshot packs, as bits: the owners (a palette of the owners present, then an index per region), the marks (a nibble per marked region: front, plague, famine, devastated; as a list when few, else as a mask), the live towns (their regions as a list or a mask, then a size code, a capital bit and the purpose each; the era is the snapshot's unless flagged) and the ruins (region, peak size code, purpose and era each). Each snapshot stands alone, so thinning never breaks one. Stored as base-85 text (Z85's alphabet: no quote or backslash, so the save and the digest carry it as it is). */
export const MARK = { front: 1, plague: 2, famine: 4, devast: 8 } as const
const R = WORLD.regions
/* The field widths the layout writes, which the model's limits must fit (tests/world-schedule.test.ts checks them): a region and a country id in 8 bits, at most 32 owners present, purposes in 4 bits, eras in 3, the live towns in 8 and the towns in all in 9. */
export const SNAP_WIDTHS = { region: 8, ownerId: 8, owners: 32, purpose: 4, era: 3, live: 8, ruins: 9 } as const
const W = SNAP_WIDTHS
const SIZE_STEPS = 3
const front = new Uint8Array(R)
const capitalAt = new Int32Array(R)

const Z85 = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ.-:+=^!/*?&<>()[]{}@%$#'
const Z85_CODE = new Uint8Array(128)
for (let i = 0; i < Z85.length; i++) {
  Z85_CODE[Z85.charCodeAt(i)] = i
}

/* Bytes to base-85 text, four bytes (big-endian, zero-padded) to five characters. */
export function toZ85(bytes: Uint8Array, length: number): string {
  const codes: number[] = []
  for (let i = 0; i < length; i += 4) {
    let v = 0
    for (let k = 0; k < 4; k++) {
      v = v * 256 + (i + k < length ? bytes[i + k] : 0)
    }
    const at = codes.length
    for (let k = 4; k >= 0; k--) {
      codes[at + k] = Z85.charCodeAt(v % 85)
      v = Math.floor(v / 85)
    }
  }
  return String.fromCharCode.apply(null, codes)
}

export function fromZ85(text: string): Uint8Array {
  const out = new Uint8Array((text.length / 5) * 4)
  for (let i = 0, o = 0; i < text.length; i += 5, o += 4) {
    let v = 0
    for (let k = 0; k < 5; k++) {
      v = v * 85 + Z85_CODE[text.charCodeAt(i + k)]
    }
    for (let k = 3; k >= 0; k--) {
      out[o + k] = v % 256
      v = Math.floor(v / 256)
    }
  }
  return out
}

/* A bit writer over one reused buffer, most significant bit first: values of up to 16 bits gather in `acc` and leave a byte at a time. */
const buf = new Uint8Array(4096)
let bitAt = 0
let acc = 0
let held = 0
let byteAt = 0

function put(value: number, bits: number): void {
  acc = (acc << bits) | value
  held += bits
  bitAt += bits
  while (held >= 8) {
    held -= 8
    buf[byteAt++] = (acc >> held) & 255
  }
  acc &= (1 << held) - 1
}

function flush(): number {
  if (held > 0) {
    buf[byteAt++] = (acc << (8 - held)) & 255
  }
  return byteAt
}

class Bits {
  at = 0
  constructor(readonly bytes: Uint8Array) {}
  get(bits: number): number {
    let v = 0
    for (let b = 0; b < bits; b++) {
      const i = this.at >> 3
      v = v * 2 + (i < this.bytes.length ? (this.bytes[i] >> (7 - (this.at & 7))) & 1 : 0)
      this.at++
    }
    return v
  }
}

function widthOf(n: number): number {
  let w = 0
  while (1 << w < n) {
    w++
  }
  return w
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

const palette = new Int16Array(256)
const marks = new Uint8Array(R)

function putOwners(owner: Uint8Array): void {
  palette.fill(-1)
  const ids: number[] = []
  for (let r = 0; r < R; r++) {
    if (palette[owner[r]] < 0) {
      palette[owner[r]] = ids.length
      ids.push(owner[r])
    }
  }
  put(ids.length - 1, 5)
  for (const id of ids) {
    put(id, W.ownerId)
  }
  const w = widthOf(ids.length)
  for (let r = 0; r < R; r++) {
    put(palette[owner[r]], w)
  }
}

function putMarks(n: number): void {
  const mask = R + 4 * n < 12 * n
  put(mask ? 1 : 0, 1)
  if (!mask) {
    put(n, 8)
  }
  for (let r = 0; r < R; r++) {
    if (mask) {
      put(marks[r] !== 0 ? 1 : 0, 1)
    }
  }
  for (let r = 0; r < R; r++) {
    if (marks[r] !== 0) {
      if (!mask) {
        put(r, W.region)
      }
      put(marks[r], 4)
    }
  }
}

function putTowns(s: WorldState, live: City[], ruins: City[]): void {
  put(live.length, W.live)
  const mask = R < 8 * live.length
  put(mask ? 1 : 0, 1)
  const eras = live.some((c) => c.eraNow !== s.era)
  put(eras ? 1 : 0, 1)
  if (mask) {
    for (let r = 0; r < R; r++) {
      put(s.city[r] !== NO_CITY ? 1 : 0, 1)
    }
  } else {
    for (const c of live) {
      put(c.region, W.region)
    }
  }
  for (const c of live) {
    put(sizeCode(c.size), 6)
    put(capitalAt[c.region] === c.id ? 1 : 0, 1)
    put(c.purpose, W.purpose)
    if (eras) {
      put(c.eraNow, W.era)
    }
  }
  put(ruins.length, W.ruins)
  for (const c of ruins) {
    put(c.region, W.region)
    put(sizeCode(c.peak), 6)
    put(c.purpose, W.purpose)
    put(c.eraNow, W.era)
  }
}

/* The packed picture of the world as it stands, as base-85 text. */
export function packWorld(s: WorldState, land: Land, year: number): string {
  frontRegions(s, land, front)
  capitalAt.fill(-1)
  for (const c of s.countries) {
    const seat = c.ended < 0 && c.capital >= 0 ? cityById(s, c.capital) : undefined
    if (seat !== undefined && seat.diedAt < 0) {
      capitalAt[seat.region] = seat.id
    }
  }
  let n = 0
  for (let r = 0; r < R; r++) {
    marks[r] = marksOf(s, land, r, year)
    n += marks[r] !== 0 ? 1 : 0
  }
  const live: City[] = []
  for (let r = 0; r < R; r++) {
    const city = s.city[r] === NO_CITY ? undefined : cityById(s, s.city[r])
    if (city !== undefined) {
      live.push(city)
    }
  }
  const ruins = s.cities.filter((c) => c.diedAt >= 0)
  bitAt = 0
  acc = 0
  held = 0
  byteAt = 0
  putOwners(s.owner)
  putMarks(n)
  putTowns(s, live, ruins)
  return toZ85(buf, flush())
}

/* A snapshot taken inside a tick, at a moment the state defines (an era change, a keyframe, the Fall, the end), so every schedule takes the same ones. Era pictures keep the newest eraSnaps; keyframes thin to every other one and double their spacing when full. */
export function takeSnapshot(s: WorldState, land: Land, kind: number, year: number): void {
  const snap: Snapshot = { year, kind, era: s.era, stage: s.stage, ticks: s.ticks, data: packWorld(s, land, year) }
  if (s.landKey !== undefined) {
    snap.land = s.landKey
  }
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

/* A decoded snapshot: what a viewer draws for a past year. Towns: the ruins (oldest first), then the live towns in region order. */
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
  const bits = new Bits(fromZ85(snap.data))
  const count = bits.get(5) + 1
  const ids: number[] = []
  for (let i = 0; i < count; i++) {
    ids.push(bits.get(W.ownerId))
  }
  const w = widthOf(count)
  const owner = new Uint8Array(R)
  for (let r = 0; r < R; r++) {
    owner[r] = ids[bits.get(w)]
  }
  const marked = new Uint8Array(R)
  if (bits.get(1) === 1) {
    for (let r = 0; r < R; r++) {
      marked[r] = bits.get(1)
    }
    for (let r = 0; r < R; r++) {
      marked[r] = marked[r] === 1 ? bits.get(4) : 0
    }
  } else {
    const n = bits.get(8)
    for (let i = 0; i < n; i++) {
      const r = bits.get(W.region)
      marked[r] = bits.get(4)
    }
  }
  const liveCount = bits.get(W.live)
  const mask = bits.get(1) === 1
  const eras = bits.get(1) === 1
  const regions: number[] = []
  if (mask) {
    for (let r = 0; r < R; r++) {
      if (bits.get(1) === 1) {
        regions.push(r)
      }
    }
  } else {
    for (let i = 0; i < liveCount; i++) {
      regions.push(bits.get(W.region))
    }
  }
  const live: PastWorld['towns'] = []
  for (const region of regions) {
    const size = sizeOfCode(bits.get(6))
    const capital = bits.get(1) === 1
    const purpose = bits.get(W.purpose)
    live.push({ region, size, capital, ruin: false, purpose, era: eras ? bits.get(W.era) : snap.era })
  }
  const towns: PastWorld['towns'] = []
  const ruinCount = bits.get(W.ruins)
  for (let i = 0; i < ruinCount; i++) {
    const region = bits.get(W.region)
    const size = sizeOfCode(bits.get(6))
    const purpose = bits.get(W.purpose)
    towns.push({ region, size, capital: false, ruin: true, purpose, era: bits.get(W.era) })
  }
  return { year: snap.year, era: snap.era, stage: snap.stage, kind: snap.kind, owner, marks: marked, towns: towns.concat(live) }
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

/* The text the snapshots hold (one byte a character: the alphabet is ASCII). */
export function snapshotBytes(s: WorldState): number {
  let n = 0
  for (const snap of [...s.snaps.era, ...s.snaps.keys]) {
    n += snap.data.length
  }
  return n
}


/* The longest snapshot text the layout can write: owners present at most countriesAlive and NONE, every region marked, and every town the world can hold (citiesAlive live and ruinsKept ruins, all of them ruins at 21 bits, the costlier kind). */
export const MAX_SNAP_CHARS = Math.ceil((5 + (WORLD.countriesAlive + 1) * 8 + R * widthOf(WORLD.countriesAlive + 1) + 1 + R * 5 + 8 + 2 + R + 9 + (WORLD.citiesAlive + WORLD.ruinsKept) * 21) / 32) * 5
