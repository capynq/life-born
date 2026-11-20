import { describe, expect, test } from 'bun:test'
import { Flag, Kind } from '../src/sim/bodies'
import { NameBook, type BookContext, type NameFrame } from '../src/names/book'
import type { FeedRecord, FeedType } from '../src/worker/feed'
import { observedToasts, storyMessages } from '../src/ui/toastPolicy'
import type { Message } from '../src/ui/messages'

const NO_CTX: BookContext = {
  galaxyNameOfBody: () => undefined,
  heartTitleOf: () => null,
  hostOfSystem: () => undefined,
  massOf: () => undefined,
}

function fr(type: FeedType, time: number, subjectId: number, otherId: number, extra?: Record<string, number | string | boolean>): FeedRecord {
  return { type, time, subjectId, otherId, x: 0, y: 0, value: 0, extra }
}

function frameOf(bodies: { id: number; kind: number; flags?: number }[], time: number): NameFrame {
  return {
    count: bodies.length,
    time,
    id: bodies.map((b) => b.id),
    kind: bodies.map((b) => b.kind),
    flags: bodies.map((b) => b.flags ?? 0),
    holeState: bodies.map(() => 0),
  }
}

describe('story toasts for adopted stars', () => {
  test('each life event raises one toast', () => {
    const book = new NameBook(2)
    book.apply([fr('starBorn', 1, 10, -1), fr('starBorn', 1, 60, -1)], NO_CTX)
    const adopted = book.rename(10, 'Lighthouse', 2)
    expect(adopted.ok && storyMessages(adopted.changes).map((m) => m.key)).toEqual(['starAdopted'])
    const giant = book.observeFrame(frameOf([{ id: 10, kind: Kind.Star, flags: Flag.Giant }], 3), 0, NO_CTX)
    expect(storyMessages(giant).map((m) => m.key)).toEqual(['yourStarGiant'])
    const eaten = book.apply([fr('blackHoleCapture', 4, 60, 10, { tidal: false })], NO_CTX)
    expect(storyMessages(eaten).map((m) => m.key)).toEqual(['yourStarSwallowed'])
  })

  test('Quiet mode raises none but still logs', () => {
    const shown: string[][] = []
    const logged: Message[] = []
    const sink = observedToasts(
      {
        push: (messages) => {
          shown.push([...messages])
        },
      },
      (message) => {
        logged.push(message)
      },
      () => true,
      () => 1,
    )
    const messages = storyMessages([{ key: 10, name: 'Lighthouse', story: { kind: 'adopted', time: 1, text: 'You named this star Lighthouse', x: 0, y: 0 }, ended: false }])
    sink.push(messages)
    expect(shown).toEqual([])
    expect(logged.map((m) => m.key)).toEqual(['starAdopted'])
  })

  test('a red giant is announced once', () => {
    const book = new NameBook(2)
    book.apply([fr('starBorn', 1, 10, -1)], NO_CTX)
    book.rename(10, 'Lighthouse', 2)
    const first = book.observeFrame(frameOf([{ id: 10, kind: Kind.Star, flags: Flag.Giant }], 3), 0, NO_CTX)
    const again = book.observeFrame(frameOf([{ id: 10, kind: Kind.Star, flags: Flag.Giant }], 4), 1000, NO_CTX)
    expect(first.length).toBe(1)
    expect(again.length).toBe(0)
  })
})
