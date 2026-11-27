import { HAND_HEADER, HAND_ROW, HAND_ROW_COLUMNS } from '../features/hand/frame'

/* The page's reading of `frame.hand` (LB-8, features/hand/frame.ts): the header (sparks spent, and the answer to the last command: seq, 1 applied or 0 missed, reason), then per host with a hand its climate word, comet bits, last strike, shield rows and mark rows. Decoded once per frame array and copied out, so a recycled frame cannot change what was read. */

export interface HandShieldView {
  slot: number
  fromBin: number
  untilBin: number
  blocked: number
  spared: number
}

export interface HandMarkView {
  slot: number
  moon: number
  bin: number
  kind: number
}

export interface HostHand {
  climate: number
  comet: number
  struck: number
  shields: readonly HandShieldView[]
  marks: readonly HandMarkView[]
}

export interface HandBook {
  spent: number
  last: readonly [number, number, number]
  hosts: ReadonlyMap<number, HostHand>
}

export interface HandColumns {
  id?: ArrayLike<number>
  hand?: Float64Array
}

const EMPTY_BOOK: HandBook = { spent: 0, last: [0, 0, 0], hosts: new Map() }
const books = new WeakMap<Float64Array, HandBook>()

interface HostRows {
  climate: number
  comet: number
  struck: number
  shields: HandShieldView[]
  marks: HandMarkView[]
}

function hostOf(hosts: Map<number, HostRows>, id: number): HostRows {
  let host = hosts.get(id)
  if (host === undefined) {
    host = { climate: 0, comet: 0, struck: -1, shields: [], marks: [] }
    hosts.set(id, host)
  }
  return host
}

function decode(hand: Float64Array): HandBook {
  const hosts = new Map<number, HostRows>()
  for (let o = HAND_HEADER; o + HAND_ROW_COLUMNS <= hand.length; o += HAND_ROW_COLUMNS) {
    const host = hostOf(hosts, hand[o])
    const kind = hand[o + 1]
    if (kind === HAND_ROW.record) {
      host.climate = hand[o + 4]
      host.comet = hand[o + 5]
      host.struck = hand[o + 6]
    } else if (kind === HAND_ROW.shield) {
      host.shields.push({ slot: hand[o + 2], fromBin: hand[o + 4], untilBin: hand[o + 5], blocked: hand[o + 6], spared: hand[o + 7] })
    } else if (kind === HAND_ROW.mark) {
      host.marks.push({ slot: hand[o + 2], moon: hand[o + 3], bin: hand[o + 4], kind: hand[o + 5] })
    }
  }
  return { spent: hand[0], last: [hand[1], hand[2], hand[3]], hosts }
}

export function handBookOf(hand: Float64Array | undefined): HandBook {
  if (hand === undefined || hand.length < HAND_HEADER) {
    return EMPTY_BOOK
  }
  let book = books.get(hand)
  if (book === undefined) {
    book = hand.length === HAND_HEADER && hand[0] === 0 && hand[1] === 0 ? EMPTY_BOOK : decode(hand)
    books.set(hand, book)
  }
  return book
}

export function hostHandOf(columns: HandColumns, hostId: number): HostHand | undefined {
  return columns.hand === undefined || columns.hand.length <= HAND_HEADER ? undefined : handBookOf(columns.hand).hosts.get(hostId)
}

/* The climate word of the host at `index` (a signed nibble per slot, bombardment.ts), 0 while it carries none: every page reader of a host's worlds passes it to effectiveSpec, so a nudged world is drawn, classed and summed as the sim sees it. */
export function hostClimate(columns: HandColumns, index: number): number {
  if (columns.hand === undefined || columns.hand.length <= HAND_HEADER || columns.id === undefined) {
    return 0
  }
  return hostHandOf(columns, columns.id[index])?.climate ?? 0
}
