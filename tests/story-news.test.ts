import { describe, expect, test } from 'bun:test'
import { CivBook } from '../src/app/civBook'
import { Kind } from '../src/sim/bodies'
import { StarWatch } from '../src/story/play/starWatch'
import { WorldNews } from '../src/story/play/worldNews'
import { starFactsAt } from '../src/story/system/starFacts'
import { VillageWatch } from '../src/story/village/villageWatch'
import { LAND_RUNG } from '../src/surface/lifeGate'
import { CIV_ROW_COLUMNS } from '../src/features/civs/frame'
import { LIFE_COLUMNS, lifeRowsOf } from '../src/features/life/frame'
import type { FrameData } from '../src/worker/protocol'
import { WorldTablesStore } from '../src/worker/worldTables'
import { FIXTURE_COARSE, FIXTURE_MINDS, openSave } from './helpers/civSim'
import { firstStar, openAge600 } from './helpers/storyStar'

const indexOf = (frame: FrameData, hostId: number): number => frame.id.subarray(0, frame.count).indexOf(hostId)

function newsOf(first: FrameData, seed: number, hostId: number) {
  const line = { frame: first }
  const watch = new StarWatch(() => line.frame, seed, starFactsAt(first, seed, indexOf(first, hostId), first.time), first.time)
  const watched: (number | null)[] = []
  const villages = new VillageWatch({ worlds: new WorldTablesStore(), watchWorld: (world) => void watched.push(world?.slot ?? null) }, seed)
  return { line, watch, watched, news: new WorldNews(() => line.frame, watch, villages) }
}

/* The worlds of the stars peoples live at, by the page's own reader of the same tables: born there, sitting there, settled there. */
function lived(frame: FrameData) {
  const book = new CivBook()
  book.read(frame)
  const born = new Set<string>()
  const seats = new Set<string>()
  const colonies = new Set<string>()
  for (const c of book.civs.values()) {
    born.add(`${c.homeHost}/${c.slot}`)
    seats.add(`${c.seatHost}/${c.seatSlot}`)
  }
  for (let k = 0; k < book.count; k++) {
    colonies.add(`${book.host[k]}/${book.colony[k]}`)
  }
  return { born, seats, colonies }
}

describe('a world is held by a people', () => {
  test('and to ask it of another world does not turn the watch from the one she stands on', () => {
    const { frame, seed } = openAge600()
    const { news, watch, watched } = newsOf(frame, seed, firstStar(frame, seed).cradle.hostId)
    const [here, there] = watch.facts.planets
    news.of(here.slot, -1)
    expect(news.hasPeople(there.slot)).toBe(news.of(here.slot, -1).peopled)
    expect(watched).toEqual([here.slot])
  })

  for (const [name, path] of [['two peoples', FIXTURE_MINDS], ['many peoples', FIXTURE_COARSE]] as const) {
    test(`where the game says one was born, sits or has settled: ${name}`, () => {
      const host = openSave(path)
      const { frame } = host.snapshot(0)
      const { born, seats, colonies } = lived(frame)
      const seen = { born: 0, seats: 0, colonies: 0, empty: 0 }
      const hosts = new Set([...born, ...seats, ...colonies].map((k) => Number(k.split('/')[0])))
      for (const hostId of [...hosts].slice(0, 160)) {
        const at = indexOf(frame, hostId)
        if (at < 0 || frame.kind[at] !== Kind.Star) {
          continue
        }
        const { news, watch } = newsOf(frame, host.region.seed, hostId)
        for (const { slot } of watch.facts.planets) {
          const key = `${hostId}/${slot}`
          const people = born.has(key) || seats.has(key) || colonies.has(key)
          expect([key, news.of(slot, -1).peopled]).toEqual([key, people])
          seen.born += born.has(key) && !colonies.has(key) ? 1 : 0
          seen.seats += seats.has(key) ? 1 : 0
          seen.colonies += colonies.has(key) ? 1 : 0
          seen.empty += people ? 0 : 1
        }
      }
      expect(seen.empty).toBeGreaterThan(0)
      expect(seen.seats).toBeGreaterThan(0)
    })
  }
})

test('a people that moved holds the world it was born on and the one it sits on', () => {
  const host = openSave(FIXTURE_MINDS)
  const { frame } = host.snapshot(0)
  const { cradle } = firstStar(frame, host.region.seed)
  const civRows = frame.civRows.slice(0, CIV_ROW_COLUMNS)
  const moved = { ...frame, civRows, civLights: new Float64Array(0) }
  const book = new CivBook()
  civRows.set([cradle.hostId, cradle.wet], 19)
  book.read(moved)
  const [people] = book.civs.values()
  expect([people.seatHost, people.seatSlot]).toEqual([cradle.hostId, cradle.wet])
  expect(newsOf(moved, host.region.seed, cradle.hostId).news.of(cradle.wet, -1).peopled).toBe(true)
  expect(newsOf(moved, host.region.seed, people.homeHost).news.of(people.slot, -1).peopled).toBe(true)
})

describe('the news of a world', () => {
  const { frame, seed } = openAge600()
  const { cradle } = firstStar(frame, seed)
  const at = indexOf(frame, cradle.hostId)
  const later = (change: Partial<FrameData>): FrameData => ({ ...frame, worldYear: frame.worldYear + 1, ...change })
  const rows = frame.lifeRows.slice()
  const row = lifeRowsOf(rows).findIndex((k) => k.hostId === cradle.hostId && k.slot === cradle.wet)
  rows[row * LIFE_COLUMNS + 1] = cradle.wet | (2 << 3) | (LAND_RUNG << 5)
  const open = () => newsOf(frame, seed, cradle.hostId)

  test('tells the life of a planet, not of its moons nor of another planet, once the frame is a new one', () => {
    const { line, news } = open()
    expect(news.of(cradle.wet, -1)).toMatchObject({ year: frame.worldYear, mode: 1, rung: 0, star: 'burns', peopled: false })
    line.frame = { ...frame, lifeRows: rows }
    expect(news.of(cradle.wet, -1).rung).toBe(0)
    line.frame = later({ lifeRows: rows })
    expect(news.of(cradle.wet, -1)).toMatchObject({ year: frame.worldYear + 1, mode: 2, rung: LAND_RUNG })
    expect(news.of(cradle.wet, 0).rung).toBe(0)
    expect(news.of(cradle.wet + 1, -1).rung).toBe(0)
  })

  test('says the years asked for have run only when they have', () => {
    const { line, news } = open()
    const told = (runTo: number): boolean => {
      line.frame = { ...frame, runTo }
      return news.of(cradle.wet, -1).arrived
    }
    expect([-1, frame.worldYear + 1, frame.worldYear].map(told)).toEqual([false, false, true])
  })

  test('says what became of her star', () => {
    const { line, news, watch } = open()
    const { facts } = watch
    expect(watch.against(facts)).toBe('same')
    line.frame = later({ lifeRows: rows })
    news.of(cradle.wet, -1)
    expect(watch.against(facts)).toBe('changed')
    const kind = frame.kind.slice()
    kind[at] = Kind.WhiteDwarf
    line.frame = later({ kind, worldYear: frame.worldYear + 2 })
    expect(news.of(cradle.wet, -1).star).toBe('dead')
    expect(watch.against(facts)).toBe('others')
    const id = frame.id.slice()
    id[at] = 1e9
    line.frame = later({ id, worldYear: frame.worldYear + 3 })
    expect(news.of(cradle.wet, -1)).toMatchObject({ star: 'gone', prep: null })
    expect(watch.against(facts)).toBe('others')
  })
})
