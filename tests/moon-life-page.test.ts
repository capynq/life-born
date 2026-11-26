import { describe, expect, test } from 'bun:test'
import { LifeBook } from '../src/app/lifeBook'
import { LifeWatch } from '../src/app/lifeWatch'
import { SavedBook } from '../src/app/savedBodies'
import { LIFE_COLUMNS, type LifeRow } from '../src/features/life/frame'
import { Kind } from '../src/sim/bodies'
import { LIFE_CAUSE } from '../src/systems/life'
import { moonDrawSlot, rogueDrawSlot } from '../src/systems/moons'
import type { FeedDraft, PinKey } from '../src/ui/feedTypes'
import type { Message } from '../src/ui/messages'
import type { FrameData } from '../src/worker/protocol'

const HOST = 7
const ROGUE = 9
const PARENT = 2
const MOON = moonDrawSlot(PARENT, 0)
const ROGUE_SLOT = rogueDrawSlot(PARENT)

const row = (hostId: number, slot: number, mode: 0 | 1 | 2, rung: number, since = 100): LifeRow => ({ hostId, slot, mode, rung, cause: LIFE_CAUSE.none, since, endedAt: -1 })

/* A moon row shares its parent's host id and parent slot; without its own key it would land on another host's planet (hostId x 8 + slot). */
const collided = HOST + 8 + PARENT

describe('a living moon or rogue never reads as a planet in the LifeBook', () => {
  test('a moon with no planet row: no planet reader sees it', () => {
    const book = new LifeBook()
    book.load([row(HOST, MOON, 2, 5), row(ROGUE, ROGUE_SLOT, 2, 4)])
    expect(book.rowOf(HOST, PARENT)).toBeUndefined()
    expect(book.rungOf(HOST, PARENT)).toBe(0)
    expect(book.rungOf(collided, 0)).toBe(0)
    expect(book.rowOf(HOST, MOON)).toBeUndefined()
    expect(book.aliveRows).toEqual([])
    expect(book.tally(null, () => [0, 1, 2, 3, 4, 5, 6, 7])).toEqual({ worlds: 0, ice: 0, minds: 0 })
    expect(book.aliveWorlds.map((r) => r.slot)).toEqual([MOON, ROGUE_SLOT])
  })

  test('a parent row followed by its moon row keeps the parent\'s rung, loss and tally', () => {
    const book = new LifeBook()
    book.load([row(HOST, PARENT, 1, 3), row(HOST, MOON, 2, 5)])
    expect(book.rowOf(HOST, PARENT)).toEqual(row(HOST, PARENT, 1, 3))
    expect(book.rungOf(HOST, PARENT)).toBe(3)
    expect(book.aliveRows).toEqual([row(HOST, PARENT, 1, 3)])
    expect(book.tally(null, () => [PARENT])).toEqual({ worlds: 1, ice: 0, minds: 0 })
    book.noteLoss(HOST, MOON, { cause: LIFE_CAUSE.star, time: 1 })
    expect(book.lossOf(HOST, PARENT)).toBeUndefined()
    expect(book.lossOf(collided, 0)).toBeUndefined()
  })
})

function frameOf(rows: readonly LifeRow[]): FrameData {
  const out = new Float64Array(rows.length * LIFE_COLUMNS)
  rows.forEach((r, k) => {
    out[k * LIFE_COLUMNS] = r.hostId
    out[k * LIFE_COLUMNS + 1] = (r.slot & 7) | (r.mode << 3) | (r.rung << 5) | (r.cause << 8) | ((r.slot >> 3) << 11)
    out[k * LIFE_COLUMNS + 2] = r.since
    out[k * LIFE_COLUMNS + 3] = r.endedAt
  })
  return { count: 2, id: [HOST, ROGUE], kind: [Kind.Star, Kind.Planet], sysId: [70, 70], x: [3, 30], y: [4, 40], time: 1000, epochTime: 900, lifeRows: out } as unknown as FrameData
}

function watchRig() {
  const toasts: Message[] = []
  const rows: FeedDraft[] = []
  const pinned = new Set<PinKey>()
  const saved = new SavedBook(() => [])
  saved.importState([{ kind: 'planet', id: 70, planet: PARENT }])
  const watch = new LifeWatch({
    book: new LifeBook(),
    log: {
      hasPinned: (pin) => pinned.has(pin),
      push: (draft) => {
        rows.push(draft)
        if (draft.pin !== undefined) {
          pinned.add(draft.pin)
        }
      },
    },
    toasts: { push: (messages) => toasts.push(...messages) },
    world: { planetName: (_host, index) => `Aurelia ${index}`, worldName: (host, _sysId, slot) => (slot === MOON ? `Moon of ${host}` : `Rogue ${host}`) },
    saved,
  })
  return { watch, toasts, rows, pinned }
}

const event = (type: 'lifeRose' | 'lifeFell', index: number, hostId: number, from: number, to: number, cause = 0) => ({ type, time: 1000, sysId: 70, hostId, index, from, to, mode: 2, cause, x: 3, y: 4 }) as never

describe('LifeWatch tells a moon or a rogue by its own name, never as its parent', () => {
  test('a moon takes First life by its own name, pointing at its parent planet; its fall is not told as the saved parent\'s', () => {
    const { watch, toasts, rows } = watchRig()
    watch.observe(frameOf([]), 0)
    watch.noteEvent(event('lifeRose', MOON, HOST, 0, 1), 10)
    expect(toasts.map((t) => t.key)).toEqual(['firstLife'])
    expect(toasts[0].text).toContain(`Moon of ${HOST}`)
    expect(toasts[0].where?.subject).toMatchObject({ kind: 'planet', sysId: 70, planetIndex: PARENT })
    watch.noteEvent(event('lifeFell', MOON, HOST, 5, 0, LIFE_CAUSE.star), 20)
    expect(toasts).toHaveLength(1)
    expect(rows.map((r) => r.pin)).toEqual(['firstLife'])
    expect(watch.toldRecently(70, PARENT, 21)).toBe(false)
  })

  test('a rogue already living when the page opens is pinned quietly by its own name, at the rogue', () => {
    const { watch, toasts, rows } = watchRig()
    watch.observe(frameOf([row(ROGUE, ROGUE_SLOT, 2, 4, 400)]), 0)
    expect(toasts).toEqual([])
    expect(rows.map((r) => [r.pin, r.text.includes(`Rogue ${ROGUE}`), r.subject.kind, r.subject.id, r.time])).toEqual([['firstLife', true, 'rogue', ROGUE, 500]])
  })
})
