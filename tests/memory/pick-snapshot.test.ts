import { expect, test } from 'bun:test'
import { PickSnapshots } from '../../src/render/pickSnapshot'
import type { BodyView } from '../../src/render/view'
import type { FrameData } from '../../src/worker/protocol'

const COLUMNS = {
  id: Uint32Array,
  kind: Uint8Array,
  radius: Float32Array,
  flags: Uint8Array,
  mass: Float32Array,
  age: Float32Array,
  life: Float32Array,
  pairStage: Uint8Array,
  pairMassA: Float32Array,
  pairMassB: Float32Array,
  pairSep: Float32Array,
  sysId: Int32Array,
  sysMask: Uint32Array,
  sysCut: Float32Array,
  sysForming: Uint16Array,
  rogueIdx: Uint8Array,
} as const

/* A frame of `count` bodies in arrays with room for more, every column told apart by `salt`. */
function shot(count: number, salt: number): { frame: FrameData; view: BodyView } {
  const columns = Object.entries(COLUMNS).map(([name, Type], k) => [name, new Type(Array.from({ length: count + 3 }, (_, i) => salt + k + i))])
  const frame = { count, ...Object.fromEntries(columns) } as FrameData
  const x = Float64Array.from({ length: count + 5 }, (_, i) => salt + i + 0.125)
  const y = Float64Array.from({ length: count + 5 }, (_, i) => -salt - i - 0.375)
  return { frame, view: { count, kind: frame.kind, radius: frame.radius, x, y } }
}

function expectHolds(kept: object, count: number, salt: number): void {
  const { frame, view } = shot(count, salt)
  const snapshot = kept as Record<string, ArrayLike<number>>
  for (const name of Object.keys(COLUMNS) as (keyof typeof COLUMNS)[]) {
    expect(snapshot[name].length).toBe(count)
    expect(Array.from(snapshot[name])).toEqual(Array.from(frame[name].subarray(0, count)))
  }
  expect(Array.from(snapshot.x)).toEqual(Array.from(view.x).slice(0, count))
  expect(Array.from(snapshot.y)).toEqual(Array.from(view.y).slice(0, count))
}

test('a snapshot holds its frame, each column of the length of the count', () => {
  const pool = new PickSnapshots()
  const { frame, view } = shot(7, 11)
  const kept = pool.take(view, frame)
  expect(kept.count).toBe(7)
  expectHolds(kept, 7, 11)
})

test('the snapshot before stays whole while the next is taken', () => {
  const pool = new PickSnapshots()
  const first = shot(6, 1)
  const second = shot(6, 40)
  const before = pool.take(first.view, first.frame)
  const after = pool.take(second.view, second.frame)
  expect(after.id).not.toBe(before.id)
  expectHolds(before, 6, 1)
  expectHolds(after, 6, 40)
})

test('the second snapshot after one writes over its arrays', () => {
  const pool = new PickSnapshots()
  const takes = [1, 40, 80].map((salt) => {
    const { frame, view } = shot(6, salt)
    return pool.take(view, frame)
  })
  expect(takes[2].id).toBe(takes[0].id)
  expectHolds(takes[0], 6, 80)
  expectHolds(takes[1], 6, 40)
})

test('a count that falls or grows keeps the lengths exact', () => {
  const pool = new PickSnapshots()
  for (const [count, salt] of [[20, 1], [20, 2], [4, 3], [5, 4], [90, 5], [89, 6], [0, 7], [33, 8]]) {
    const { frame, view } = shot(count, salt)
    const kept = pool.take(view, frame)
    expect(kept.count).toBe(count)
    expectHolds(kept, count, salt)
  }
})

test('the pairs of the view go with their snapshot', () => {
  const pool = new PickSnapshots()
  const { frame, view } = shot(3, 1)
  const pairs = { of: () => undefined } as unknown as BodyView['pairs']
  expect(pool.take({ ...view, pairs }, frame).pairs).toBe(pairs)
  expect(pool.take(view, frame).pairs).toBeUndefined()
})
