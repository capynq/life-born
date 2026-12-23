import { describe, expect, test } from 'bun:test'
import { LifeBook, LIFE_INGEST_MS } from '../src/app/lifeBook'
import { LifeWatch, LIFE_BACKFILL_MS, LIFE_TOLD_MS } from '../src/app/lifeWatch'
import { SavedBook } from '../src/app/savedBodies'
import { LIFE_COLUMNS } from '../src/features/life/frame'
import { LIFE_CAUSE } from '../src/systems/life'
import { BIOME, generateClimate, generateSurface, samplePlanet, type Climate } from '../src/surface'
import { GATE_BARE, GATE_FULL, GATE_NONE, GATE_PALE, lifeGateOf } from '../src/surface/lifeGate'
import { lifeCardLines, lifeIceLine, lifeMindsLine, lifeOnSuffix, lifeStory, lifeTallyLine, lifeTintOf, lifeTipText } from '../src/ui/describeLife'
import { planetFacts } from '../src/ui/cardFacts'
import type { FeedDraft, PinKey } from '../src/ui/feedTypes'
import type { Message } from '../src/ui/messages'
import type { FrameData } from '../src/worker/protocol'
import { Kind } from '../src/sim/bodies'
import { emptyLive, LiveMeasure } from '../src/galaxies/measure'
import { systemOfStar } from '../src/systems'
import { GAME_MASS_PER_SUN } from '../src/systems/star'
import { allocateFrame } from '../src/worker/frameData'
import type { LifeRow } from '../src/features/life/frame'

function rowsOf(...rows: { host: number; slot: number; mode: number; rung: number; cause?: number; since?: number; endedAt?: number }[]): Float64Array {
  const out = new Float64Array(rows.length * LIFE_COLUMNS)
  rows.forEach((row, k) => {
    out[k * LIFE_COLUMNS] = row.host
    out[k * LIFE_COLUMNS + 1] = row.slot | (row.mode << 3) | (row.rung << 5) | ((row.cause ?? 0) << 8)
    out[k * LIFE_COLUMNS + 2] = row.since ?? 100
    out[k * LIFE_COLUMNS + 3] = row.endedAt ?? -1
  })
  return out
}

describe('the words of a world with life', () => {
  test('each rung has its own short word, and under-ice life says where it lives', () => {
    expect([1, 2, 3, 4, 5, 6, 7].map((rung) => lifeStory({ mode: 1, rung }))).toEqual(['Microbes live here', 'Sun-eating microbes', 'Oxygen skies', 'Complex cells', 'Many-celled life', 'Life on land', 'Minds have risen'])
    expect(lifeStory({ mode: 2, rung: 5 })).toBe('Many-celled life under the ice')
    expect(lifeStory({ mode: 2, rung: 1 })).toBe('Microbes under the ice')
    expect(lifeStory({ mode: 2, rung: 7 })).toBe('Minds under the ice')
    expect(lifeStory({ mode: 1, rung: 0 })).toBe('')
    expect(lifeStory(undefined)).toBe('')
  })

  test('the strip tint groups microbes, complex life and minds', () => {
    expect([0, 1, 3, 4, 6, 7].map(lifeTintOf)).toEqual([0, 1, 1, 2, 2, 3])
  })

  test('the galaxy tally names the ice worlds and the minds only when there are some, and nothing when there is no life', () => {
    expect(lifeTallyLine(0)).toBe('')
    expect(lifeTallyLine(1)).toBe('Life on 1 world')
    expect(lifeTallyLine(237)).toBe('Life on 237 worlds')
    expect(lifeIceLine(0)).toBe('')
    expect(lifeIceLine(1)).toBe('Life under ice on 1 world')
    expect(lifeIceLine(193)).toBe('Life under ice on 193 worlds')
    expect(lifeOnSuffix(0)).toBe('')
    expect(lifeOnSuffix(41)).toBe(' · life on 41')
    expect(lifeMindsLine(0)).toBe('')
    expect(lifeMindsLine(1)).toBe('Minds on 1 world')
    expect(lifeMindsLine(5)).toBe('Minds on 5 worlds')
    expect(lifeTipText(55, 181, 5)).toBe('Life on 55 worlds · life under ice on 181 worlds · minds on 5 worlds')
    expect(lifeTipText(0, 0, 0)).toBe('')
  })

  test('a living world gets its story and its step, a lost one says so, a lifeless one stays quiet', () => {
    const alive = lifeCardLines({ mode: 1, rung: 5, since: 0, endedAt: -1 }, undefined, 360, 400)
    expect(alive).toEqual({ story: 'Many-celled life', step: 'Life step 5 of 7', span: 'Habitable for 1 Gyr' })
    expect(lifeCardLines({ mode: 2, rung: 4, since: 0, endedAt: -1 }, undefined, 360, 400).step).toBe('Life step 2 of 4')
    expect(lifeCardLines({ mode: 2, rung: 4, since: 0, endedAt: -1 }, undefined, 360, 400).span).toBe('Life possible for 1 Gyr')
    expect(lifeCardLines({ mode: 2, rung: 0, since: 0, endedAt: -1 }, undefined, 360, 400).span).toBe('Life possible for 1 Gyr')
    const lost = lifeCardLines({ mode: 0, rung: 0, since: 0, endedAt: 180 }, { cause: LIFE_CAUSE.star, time: 190 }, 360, 400)
    expect(lost.story).toBe('Life ended')
    expect(lost.step).toContain('its star changed')
    const fresh = lifeCardLines({ mode: 1, rung: 0, since: 0, endedAt: -1 }, undefined, 36, 40)
    expect(fresh.story).toBeUndefined()
    expect(fresh.step).toBe('No life yet')
    expect(lifeCardLines(undefined, undefined, 1, 1)).toEqual({})
  })

  test('the panel behind more lists the life story and its details', () => {
    const lines = { cls: 'Cold world', zone: 'In habitable zone', life: 'Minds have risen', lifeStep: 'Life step 7 of 7', lifeSpan: 'Habitable for 7.7 Gyr', host: 'Orbits Joron', mass: 'Mass 0.54 Earth', radius: 'Radius 0.85 Earth', orbit: 'Orbit 0.27', year: 'Year 0.21 Earth years', temp: 'Temp 255 K', moons: 'Moons 1' }
    const facts = planetFacts(lines as never)
    expect(facts.word).toBe('Cold world')
    expect(facts.more.map((row) => row.text)).toEqual(expect.arrayContaining(Object.values(lines)))
  })
})

describe('the life book', () => {
  test('it reads a row by host and planet and counts worlds and minds', () => {
    const book = new LifeBook()
    book.observe(rowsOf({ host: 5, slot: 2, mode: 1, rung: 7 }, { host: 5, slot: 3, mode: 1, rung: 1 }, { host: 9, slot: 0, mode: 0, rung: 0 }), 0)
    expect(book.rungOf(5, 2)).toBe(7)
    expect(book.rungOf(5, 3)).toBe(1)
    expect(book.rungOf(9, 0)).toBe(0)
    expect(book.rungOf(77, 0)).toBe(0)
    const habitable = (hostId: number): readonly number[] | undefined => (hostId === 5 ? [2, 3] : undefined)
    expect(book.tally(null, habitable)).toEqual({ worlds: 2, ice: 0, minds: 1 })
    expect(book.tally(new Set([5]), habitable)).toEqual({ worlds: 2, ice: 0, minds: 1 })
    expect(book.tally(new Set([9]), habitable)).toEqual({ worlds: 0, ice: 0, minds: 0 })
    book.load([{ hostId: 5, slot: 2, mode: 2, rung: 4, cause: 0, since: 0, endedAt: -1 }, { hostId: 5, slot: 3, mode: 1, rung: 0, cause: 0, since: 0, endedAt: -1 }])
    expect(book.tally(new Set([5]), habitable)).toEqual({ worlds: 0, ice: 1, minds: 0 })
  })

  test('under-ice worlds are counted apart from surface worlds, and minds under the ice still count as minds', () => {
    const book = new LifeBook()
    const habitable = (hostId: number): readonly number[] | undefined => (hostId === 5 ? [0] : undefined)
    book.load([
      { hostId: 5, slot: 0, mode: 1, rung: 2, cause: 0, since: 0, endedAt: -1 },
      { hostId: 5, slot: 1, mode: 2, rung: 7, cause: 0, since: 0, endedAt: -1 },
      { hostId: 5, slot: 2, mode: 2, rung: 1, cause: 0, since: 0, endedAt: -1 },
      { hostId: 5, slot: 3, mode: 2, rung: 2, cause: 0, since: 90, endedAt: 40 },
    ])
    expect(book.tally(null, habitable)).toEqual({ worlds: 1, ice: 3, minds: 1 })
  })

  test('shares of the universe never add up to more than the universe: disjoint galaxies sum to at most the whole, and ended or rung-0 rows are never counted', () => {
    const book = new LifeBook()
    const rows: LifeRow[] = []
    for (let host = 1; host <= 30; host++) {
      for (let slot = 0; slot < 4; slot++) {
        const rung = (host + slot) % 3 === 0 ? 0 : 1 + ((host * slot) % 7)
        rows.push({ hostId: host, slot, mode: (host + slot) % 2 === 0 ? 2 : 1, rung, cause: 0, since: 0, endedAt: rung === 0 ? 50 : -1 })
      }
    }
    book.load(rows)
    const habitable = (): readonly number[] => [0, 1, 2, 3]
    const whole = book.tally(null, habitable)
    const sets = [new Set(Array.from({ length: 10 }, (_, k) => k + 1)), new Set(Array.from({ length: 12 }, (_, k) => k + 11)), new Set([23, 24, 25, 26, 27, 28, 29, 30])]
    const parts = sets.map((members) => book.tally(members, habitable))
    expect(parts.reduce((sum, p) => sum + p.ice, 0)).toBe(whole.ice)
    expect(parts.reduce((sum, p) => sum + p.worlds, 0)).toBe(whole.worlds)
    const open = rows.filter((row) => row.rung >= 1)
    expect(whole.ice + whole.worlds).toBe(open.length)
    expect(whole.ice).toBe(open.filter((row) => row.mode === 2).length)
    expect(whole.minds).toBe(open.filter((row) => row.rung === 7).length)
    book.load(rows.map((row) => ({ ...row, rung: 0, endedAt: 60 })))
    expect(book.tally(null, habitable)).toEqual({ worlds: 0, ice: 0, minds: 0 })
  })

  test('it reads at most once per interval, and at once after an event asks for it', () => {
    const book = new LifeBook()
    expect(book.observe(rowsOf({ host: 1, slot: 0, mode: 1, rung: 1 }), 0)).toBe(true)
    expect(book.observe(rowsOf({ host: 1, slot: 0, mode: 1, rung: 2 }), LIFE_INGEST_MS / 2)).toBe(false)
    expect(book.rungOf(1, 0)).toBe(1)
    book.forceRead()
    expect(book.observe(rowsOf({ host: 1, slot: 0, mode: 1, rung: 2 }), LIFE_INGEST_MS / 2)).toBe(true)
    expect(book.rungOf(1, 0)).toBe(2)
  })

  test('a loss is kept until the world has life again', () => {
    const book = new LifeBook()
    book.observe(rowsOf({ host: 1, slot: 0, mode: 1, rung: 3 }), 0)
    book.noteLoss(1, 0, { cause: LIFE_CAUSE.impact, time: 50 })
    book.observe(rowsOf({ host: 1, slot: 0, mode: 1, rung: 0 }), LIFE_INGEST_MS)
    expect(book.lossOf(1, 0)).toEqual({ cause: LIFE_CAUSE.impact, time: 50 })
    book.observe(rowsOf({ host: 1, slot: 0, mode: 1, rung: 1 }), LIFE_INGEST_MS * 2)
    expect(book.lossOf(1, 0)).toBeUndefined()
  })
})

describe('the globe shows only the life its world has', () => {
  const planet = samplePlanet('temperate', 11)
  const surface = generateSurface(planet, 'temperate', 11)
  const green = (climate: Climate): number => {
    let n = 0
    for (const b of climate.biome) {
      if (b === BIOME.temperateForest || b === BIOME.rainforest || b === BIOME.grassland || b === BIOME.taiga || b === BIOME.wetland) {
        n++
      }
    }
    return n
  }
  const look = (life?: number) => ({ metals: 1, age: 1000, tone: 0.55, ...(life === undefined ? {} : { life }) })

  test('the gate groups the rungs', () => {
    expect([undefined, 0, 2, 3, 5, 6, 7].map(lifeGateOf)).toEqual([GATE_NONE, GATE_PALE, GATE_PALE, GATE_BARE, GATE_BARE, GATE_FULL, GATE_FULL])
  })

  test('no green land before land life, and the green returns with it', () => {
    const ungated = generateClimate(surface, planet, 288, 0, 0.4, look())
    const lifeless = generateClimate(surface, planet, 288, 0, 0.4, look(0))
    const oxygen = generateClimate(surface, planet, 288, 0, 0.4, look(5))
    const land = generateClimate(surface, planet, 288, 0, 0.4, look(6))
    expect(green(ungated)).toBeGreaterThan(0)
    expect(green(lifeless)).toBe(0)
    expect(green(oxygen)).toBe(0)
    expect(green(land)).toBe(green(ungated))
    expect(land.biome).toBe(ungated.biome)
  })

  test('the sky stays pale until oxygen air, and only on a wet world', () => {
    expect(generateClimate(surface, planet, 288, 0, 0.4, look(2)).paleSky).toBe(true)
    expect(generateClimate(surface, planet, 288, 0, 0.4, look(3)).paleSky).toBeUndefined()
    expect(generateClimate(surface, planet, 288, 0, 0.4, look()).paleSky).toBeUndefined()
    const dry = samplePlanet('desert', 11)
    expect(generateClimate(generateSurface(dry, 'desert', 11), dry, 330, 0, 0.4, look(0)).paleSky).toBeUndefined()
  })

  test('a gated climate is shared between callers, and a painted one per rung', () => {
    expect(generateClimate(surface, planet, 288, 0, 0.4, look(2)).biome).toBe(generateClimate(surface, planet, 288, 0, 0.4, look(1)).biome)
    expect(generateClimate(surface, planet, 288, 0, 0.4, look(2))).toBe(generateClimate(surface, planet, 288, 0, 0.4, look(2)))
  })
})

function frameOf(rows: Float64Array): FrameData {
  return { count: 1, id: [7], kind: [Kind.Star], sysId: [70], x: [3], y: [4], time: 1000, epochTime: 900, lifeRows: rows } as unknown as FrameData
}

function watchRig(saved: boolean) {
  const toasts: Message[] = []
  const rows: FeedDraft[] = []
  const pinned = new Set<PinKey>()
  const book = new SavedBook(() => [])
  if (saved) {
    book.importState([{ kind: 'planet', id: 70, planet: 2 }])
  }
  const life = new LifeBook()
  const watch = new LifeWatch({
    book: life,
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
    world: { planetName: (_host, index) => `Aurelia ${index}` },
    saved: book,
  })
  const event = (type: 'lifeRose' | 'lifeFell', from: number, to: number, cause = 0) => ({ type, time: 1000, sysId: 70, hostId: 7, index: 2, from, to, mode: 1, cause, x: 3, y: 4 }) as never
  return { watch, toasts, rows, pinned, event, life }
}

describe('the firsts and the saved-world toasts', () => {
  test('First life and First minds are told once each, as one toast and one Story row', () => {
    const { watch, toasts, rows, event } = watchRig(false)
    watch.observe(frameOf(rowsOf()), 0)
    watch.noteEvent(event('lifeRose', 0, 1), 10)
    watch.noteEvent(event('lifeRose', 1, 3), 20)
    watch.noteEvent(event('lifeRose', 3, 7), 30)
    watch.noteEvent(event('lifeRose', 0, 7), 40)
    expect(toasts.map((t) => t.key)).toEqual(['firstLife', 'firstMinds'])
    expect(rows.map((r) => r.pin)).toEqual(['firstLife', 'firstMinds'])
    expect(toasts[0].where?.subject).toMatchObject({ kind: 'planet', sysId: 70, planetIndex: 2 })
  })

  test('a life that is already there when the page opens is pinned without a toast, and a first already in the log is left alone', () => {
    const open = watchRig(false)
    open.watch.observe(frameOf(rowsOf({ host: 7, slot: 2, mode: 1, rung: 7, since: 400 })), 0)
    expect(open.toasts).toEqual([])
    expect(open.rows.map((r) => [r.pin, r.time])).toEqual([['firstLife', 500], ['firstMinds', 500]])
    const known = watchRig(false)
    known.pinned.add('firstLife')
    known.pinned.add('firstMinds')
    known.watch.observe(frameOf(rowsOf({ host: 7, slot: 2, mode: 1, rung: 7 })), 0)
    known.watch.noteEvent(known.event('lifeRose', 0, 1), 10)
    expect(known.rows).toEqual([])
    expect(known.toasts).toEqual([])
  })

  test('life rows that arrive later with no event (a back-fill) are pinned without a toast once they have stood a moment, and a real rise still gets its toast', () => {
    const late = watchRig(false)
    late.watch.observe(frameOf(rowsOf()), 0)
    late.watch.observe(frameOf(rowsOf({ host: 7, slot: 2, mode: 1, rung: 3, since: 400 })), 1000)
    expect(late.rows).toEqual([])
    late.watch.observe(frameOf(rowsOf({ host: 7, slot: 2, mode: 1, rung: 3, since: 400 })), 1000 + LIFE_BACKFILL_MS)
    expect(late.rows.map((r) => r.pin)).toEqual(['firstLife'])
    expect(late.toasts).toEqual([])
    late.watch.noteEvent(late.event('lifeRose', 0, 1), 3000)
    expect(late.toasts).toEqual([])
    const fresh = watchRig(false)
    fresh.watch.observe(frameOf(rowsOf()), 0)
    fresh.watch.noteEvent(fresh.event('lifeRose', 0, 1), 1000)
    fresh.watch.observe(frameOf(rowsOf({ host: 7, slot: 2, mode: 1, rung: 1 })), 1000)
    fresh.watch.observe(frameOf(rowsOf({ host: 7, slot: 2, mode: 1, rung: 1 })), 1000 + LIFE_BACKFILL_MS * 2)
    expect(fresh.toasts.map((t) => t.key)).toEqual(['firstLife'])
    expect(fresh.rows.map((r) => r.pin)).toEqual(['firstLife'])
  })

  test('only a saved world is told when its minds arrive or its life ends', () => {
    const plain = watchRig(false)
    plain.pinned.add('firstLife')
    plain.pinned.add('firstMinds')
    plain.watch.observe(frameOf(rowsOf()), 0)
    plain.watch.noteEvent(plain.event('lifeRose', 5, 7), 10)
    plain.watch.noteEvent(plain.event('lifeFell', 7, 0, LIFE_CAUSE.star), 20)
    expect(plain.toasts).toEqual([])
    const kept = watchRig(true)
    kept.pinned.add('firstLife')
    kept.pinned.add('firstMinds')
    kept.watch.observe(frameOf(rowsOf()), 0)
    kept.watch.noteEvent(kept.event('lifeRose', 5, 7), 10)
    kept.watch.noteEvent(kept.event('lifeFell', 7, 1, LIFE_CAUSE.impact), 20)
    kept.watch.noteEvent(kept.event('lifeFell', 7, 0, LIFE_CAUSE.star), 30)
    expect(kept.toasts.map((t) => t.text)).toEqual(['Minds have risen on Aurelia 2', 'Life on Aurelia 2 has ended · its star changed'])
    expect(kept.rows.map((r) => r.pin)).toEqual([undefined, undefined])
    expect(kept.watch.toldRecently(70, 2, 30 + LIFE_TOLD_MS - 1)).toBe(true)
    expect(kept.watch.toldRecently(70, 2, 30 + LIFE_TOLD_MS + 1)).toBe(false)
    expect(kept.watch.toldRecently(70, 1, 31)).toBe(false)
  })

  test('a loss the page heard is kept for the card', () => {
    const { watch, event, life } = watchRig(false)
    watch.observe(frameOf(rowsOf({ host: 7, slot: 2, mode: 1, rung: 4 })), 0)
    watch.noteEvent(event('lifeFell', 4, 0, LIFE_CAUSE.impact), 10)
    watch.observe(frameOf(rowsOf({ host: 7, slot: 2, mode: 1, rung: 0 })), 20)
    expect(life.lossOf(7, 2)).toEqual({ cause: LIFE_CAUSE.impact, time: 1000 })
  })
})

describe('surface life never exceeds the habitable worlds it sits next to', () => {
  const SEED = 4

  function starsFrame(count: number): { frame: FrameData; ids: number[] } {
    const frame = allocateFrame(count + 1)
    const ids: number[] = []
    let sys = 1
    for (let i = 0; i < count; i++) {
      while (systemOfStar(SEED, sys).planets.length === 0) {
        sys++
      }
      frame.id[i] = 1000 + i
      frame.kind[i] = Kind.Star
      frame.mass[i] = GAME_MASS_PER_SUN * (0.8 + 0.05 * (i % 6))
      frame.sysId[i] = sys++
      frame.age[i] = 5
      ids.push(frame.id[i])
    }
    frame.count = count
    return { frame, ids }
  }

  test('a stale row on a world that has left the zone is not counted, and the counts keep the invariant', () => {
    const { frame, ids } = starsFrame(60)
    const members = new Set(ids)
    const measure = new LiveMeasure(SEED)
    const live = measure.measure(frame as never, members, emptyLive())
    const book = new LifeBook()
    const rows: LifeRow[] = []
    for (let i = 0; i < ids.length; i++) {
      for (let slot = 0; slot < 8; slot++) {
        rows.push({ hostId: ids[i], slot, mode: 1, rung: 1 + ((i + slot) % 7), cause: 0, since: 0, endedAt: -1 })
      }
    }
    book.load(rows)
    const tally = book.tally(members, (id) => measure.habitableSlotsOf(id))
    const habitable = live?.habitable ?? 0
    expect(habitable).toBeGreaterThan(0)
    expect(rows.length).toBeGreaterThan(habitable)
    expect(tally.worlds - tally.ice).toBeLessThanOrEqual(habitable)
    expect(tally.worlds).toBe(habitable)
  })
})
