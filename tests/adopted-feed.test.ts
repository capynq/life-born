import { describe, expect, test } from 'bun:test'
import { FeedLog, type FeedDraft, type FeedFilter } from '../src/ui/feedPolicy'

const FILTERS: FeedFilter[] = ['critical', 'notable', 'all']

function draft(over: Partial<FeedDraft> = {}): FeedDraft {
  return { tier: 'routine', text: 'row', time: 0, subject: { kind: 'star', id: 1 }, source: 'sim', ...over }
}

describe('adopted rows in the log', () => {
  test("an adopted star's row is pinned at every filter", () => {
    const log = new FeedLog()
    log.push(draft({ adopted: 7, text: 'Lighthouse flares' }))
    for (const filter of FILTERS) {
      expect(log.visible(filter).some((e) => e.adopted === 7)).toBe(true)
    }
  })

  test('it is not merged into a burst or a loss group', () => {
    const log = new FeedLog()
    log.push(draft({ adopted: 7, burst: 'starBorn', time: 1 }))
    log.push(draft({ burst: 'starBorn', time: 2 }))
    expect(log.entries.length).toBe(2)
    expect(log.entries[0].count).toBe(1)
    log.push(draft({ adopted: 7, group: 'loss:5', groupLabel: 'Veniarmo', cause: 'engulfed', time: 3 }))
    log.push(draft({ group: 'loss:5', groupLabel: 'Veniarmo', cause: 'engulfed', time: 4 }))
    expect(log.entries.filter((e) => e.group === 'loss:5').map((e) => e.count)).toEqual([1, 1])
  })

  test('a repeat disruption of an adopted star stays notable', () => {
    const log = new FeedLog()
    log.push(draft({ tier: 'notable', tidalGalaxy: 'Veniarmo', time: 0 }))
    const plain = log.push(draft({ tier: 'notable', tidalGalaxy: 'Veniarmo', time: 10 }))
    expect(plain.tier).toBe('routine')
    const adopted = log.push(draft({ tier: 'notable', tidalGalaxy: 'Veniarmo', adopted: 7, time: 20 }))
    expect(adopted.tier).toBe('notable')
  })

  test('adopted rows survive eviction until 100 exist', () => {
    const small = new FeedLog(3)
    small.push(draft({ adopted: 7, text: 'kept' }))
    small.push(draft({ text: 'a' }))
    small.push(draft({ text: 'b' }))
    small.push(draft({ text: 'c' }))
    expect(small.entries.some((e) => e.adopted === 7)).toBe(true)
    expect(small.entries.length).toBe(3)

    const many = new FeedLog(102)
    for (let key = 1; key <= 101; key++) {
      many.push(draft({ adopted: key, text: `star ${key}` }))
    }
    many.push(draft({ adopted: 102, text: 'star 102' }))
    many.push(draft({ adopted: 103, text: 'star 103' }))
    expect(many.entries.length).toBe(102)
    expect(many.entries.some((e) => e.adopted === 1)).toBe(false)
    expect(many.entries.some((e) => e.adopted === 103)).toBe(true)
  })

  test('releasing a star un-pins later rows only', () => {
    const log = new FeedLog()
    log.push(draft({ adopted: 7, text: 'before the release' }))
    log.push(draft({ text: 'after the release' }))
    const critical = log.visible('critical')
    expect(critical.find((e) => e.text === 'before the release')?.adopted).toBe(7)
    expect(critical.find((e) => e.text === 'after the release')).toBeUndefined()
  })
})
