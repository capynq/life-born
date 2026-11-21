import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { Kind } from '../src/sim/bodies'
import type { GalaxySource } from '../src/galaxies/cluster'
import type { ChronicleEntry } from '../src/galaxies/chronicle'
import { GalaxyTracker, type Galaxy, type GalaxyEvent } from '../src/galaxies/tracker'
import { FIRST_WORLD, TITLE_TOTAL_MS, TitleScheduler, firstGalaxyBeat } from '../src/ui/titleCard'
import { GalaxySpots, HOT_MS } from '../src/app/galaxySpots'
import { IdleTour, FIRST_IDLE_MS, type IdleTourDeps } from '../src/app/idleTour'
import { GalaxyFirstToasts, GalaxyToasts } from '../src/ui/galaxyToasts'
import { PlanetToasts, ToastPacer, ToastPolicy, observedToasts, type ToastDisplay } from '../src/ui/toastPolicy'
import { takeCensus } from '../src/ui/census'
import { toastDraft } from '../src/ui/feedDraft'
import { Flag } from '../src/sim/bodies'
import { galaxyDraft } from '../src/ui/feedDraft'
import type { FeedWorld, FocusTarget } from '../src/ui/feedTypes'
import { say, type Message } from '../src/ui/messages'
import type { KeyValueStorage } from '../src/ui/onboarding'

function memoryStore(): KeyValueStorage & { data: Map<string, string> } {
  const data = new Map<string, string>()
  return {
    data,
    get: (key) => data.get(key) ?? null,
    set: (key, value) => {
      data.set(key, value)
    },
  }
}

function sourceOf(n: number): GalaxySource {
  return {
    count: n,
    id: Array.from({ length: n }, (_, i) => i),
    kind: new Array(n).fill(Kind.Star),
    x: Array.from({ length: n }, (_, i) => (i % 17) * 3),
    y: Array.from({ length: n }, (_, i) => Math.floor(i / 17) * 3),
    vx: new Array(n).fill(0),
    vy: new Array(n).fill(0),
    mass: new Array(n).fill(1),
    age: new Array(n).fill(1),
  }
}

const range = (a: number, b: number): number[] => Array.from({ length: b - a }, (_, k) => a + k)

function trackerRuns(stepS: number, groups: number[][]) {
  const tracker = new GalaxyTracker(7)
  const source = sourceOf(340)
  let time = 0
  let clock = 0
  const run = (): GalaxyEvent[] => {
    time += stepS
    clock += 2000
    ;(tracker as unknown as { finder: unknown }).finder = { linkLength: 0, find: () => groups }
    return tracker.observe(source, time, clock) ?? []
  }
  return { tracker, run }
}

describe('announcement gate', () => {
  test('a galaxy is established after 30 sim-s and 3 runs, not after 15 runs', () => {
    const { tracker, run } = trackerRuns(16, [range(0, 20)])
    run()
    run()
    run()
    expect(tracker.established).toBe(false)
    run()
    expect(tracker.established).toBe(true)
    expect(tracker.list.some((g) => g.established === true)).toBe(true)
  })

  test('a formed event is announced at the same run as establishment', () => {
    const { tracker, run } = trackerRuns(16, [range(0, 20)])
    const events: GalaxyEvent[] = []
    for (let k = 0; k < 4; k++) {
      events.push(...run())
    }
    expect(events.filter((e) => e.type === 'formed')).toHaveLength(1)
    expect(tracker.established).toBe(true)
  })
})

describe('galaxy toast keys', () => {
  test('once-keys are per universe, so a second universe in the same browser still toasts', () => {
    const store = memoryStore()
    const a = new GalaxyToasts(store, 'seed7|a')
    const b = new GalaxyToasts(store, 'seed9|b')
    const formed: GalaxyEvent = { type: 'formed', name: 'Velor' }
    expect(a.observe([formed], 0)).toEqual([{ ...say('galaxyForms', 'Velor'), featured: true }])
    expect(a.observe([formed], 10000)).toEqual([])
    expect(b.observe([formed], 0)).toEqual([{ ...say('galaxyForms', 'Velor'), featured: true }])
  })

  test('a skipped first waits and keeps its own galaxy name', () => {
    const store = memoryStore()
    const firsts = new GalaxyFirstToasts(store, 'u')
    const merge = (uid: number, name: string): ChronicleEntry => ({ kind: 'merge', time: 0, uid, name, absorbed: 'Other', absorbedUid: undefined })
    const core: ChronicleEntry = { kind: 'core', time: 0, uid: 9, name: 'Quasa', awake: true }
    expect(firsts.observe([merge(1, 'Alpha')], 0)).toEqual([say('firstMerger', 'Alpha', 'Other')])
    expect(firsts.observe([core], 1000)).toEqual([])
    expect(firsts.observe([merge(2, 'Beta')], 2000)).toEqual([])
    expect(firsts.observe([], 5000)).toEqual([say('firstQuasar', 'Quasa')])
    expect(firsts.observe([merge(3, 'Gamma')], 6000)).toEqual([])
    expect(new GalaxyFirstToasts(store, 'u').observe([merge(4, 'Delta')], 9000)).toEqual([])
  })

  test('a first toast in a second universe is not blocked by the first universe', () => {
    const store = memoryStore()
    const merge: ChronicleEntry = { kind: 'merge', time: 0, uid: 1, name: 'Alpha', absorbed: 'Other', absorbedUid: undefined }
    expect(new GalaxyFirstToasts(store, 'a').observe([merge], 0)).toHaveLength(1)
    expect(new GalaxyFirstToasts(store, 'b').observe([merge], 0)).toHaveLength(1)
  })
})

describe('birth time pins', () => {
  test('a formed row sits at the galaxy birth time, not the announce time', () => {
    const world = {
      now: () => 500,
      galaxyUid: (name: string) => (name === 'Velor' ? 4 : undefined),
      galaxyBornAt: (uid: number) => (uid === 4 ? 120 : undefined),
      galaxyAt: () => undefined,
    } as unknown as FeedWorld
    const draft = galaxyDraft({ type: 'formed', name: 'Velor' }, world)
    expect(draft.time).toBe(120)
    expect(draft.pin).toBe('galaxyFormed')
  })

  test('without a birth time the row falls back to the announce time', () => {
    const world = { now: () => 500, galaxyUid: () => undefined, galaxyAt: () => undefined } as unknown as FeedWorld
    expect(galaxyDraft({ type: 'formed', name: 'Velor' }, world).time).toBe(500)
  })
})

describe('galaxy spots', () => {
  const galaxy = { uid: 3, name: 'Velor', cx: 10, cy: 20, radius: 40, established: true } as unknown as Galaxy
  const tracker = { list: [galaxy], born: new Map([[3, { time: 50, run: 1 }]]) }

  test('a ping is queued once per event and lasts for the hot window', () => {
    const spots = new GalaxySpots(tracker)
    spots.note([{ type: 'formed', name: 'Velor' }], 1000)
    expect(spots.takePings()).toEqual([{ x: 10, y: 20, radius: 40 }])
    expect(spots.takePings()).toEqual([])
    expect(spots.isHot(3, 1000 + HOT_MS - 1)).toBe(true)
    expect(spots.isHot(3, 1000 + HOT_MS)).toBe(false)
    expect(spots.isHot(4, 1000)).toBe(false)
  })

  test('the first established galaxy is the earliest born, and is fresh only in this session', () => {
    const spots = new GalaxySpots(tracker)
    spots.note([], 700)
    expect(spots.firstUid()).toBe(3)
    expect(spots.firstFresh()).toEqual({ uid: 3, at: 700 })
    const restored = new GalaxySpots(tracker)
    restored.settleRestored()
    expect(restored.firstUid()).toBe(3)
    expect(restored.firstFresh()).toBeNull()
  })
})

describe('toast clicks and pacing', () => {
  test('a toast with a where target gets a click that calls focus with it', () => {
    const shown: { texts: string[]; onClick?: () => void }[] = []
    const display: ToastDisplay = {
      push: (texts, onClick) => {
        shown.push({ texts: [...texts], onClick })
      },
    }
    const focused: FocusTarget[] = []
    const where: FocusTarget = { subject: { kind: 'galaxy', id: 3, uid: 3 }, x: 1, y: 2, time: 5 }
    const sink = observedToasts(
      display,
      () => {},
      () => false,
      () => 0,
      () => 0,
      (target) => {
        focused.push(target)
      },
    )
    sink.push([{ ...say('galaxyForms', 'Velor'), where }])
    expect(shown).toHaveLength(1)
    shown[0].onClick?.()
    expect(focused).toEqual([where])
  })

  test('featured first toasts survive a speed above 8, routine ones do not', () => {
    const pacer = new ToastPacer()
    const forms: Message = { ...say('galaxyForms', 'Velor'), featured: true }
    const routine = say('galaxyBursts', 'Velor')
    expect(pacer.admit([forms, routine], 0, 64)).toEqual([forms])
  })

})

describe('first-galaxy idle fly', () => {
  const savedWindow = (globalThis as { window?: unknown }).window
  const savedDocument = (globalThis as { document?: unknown }).document
  beforeAll(() => {
    Object.assign(globalThis, {
      window: { addEventListener() {} },
      document: { createElement: () => ({ className: '', textContent: '', hidden: false, dataset: {}, classList: { add() {}, remove() {} }, append() {} }) },
    })
  })
  afterAll(() => {
    Object.assign(globalThis, { window: savedWindow, document: savedDocument })
  })

  function rig(first: { uid: number; at: number } | null) {
    const visits: number[] = []
    const ui = { classList: { add() {}, remove() {} }, append() {} } as unknown as HTMLElement
    const deps: IdleTourDeps = {
      ui,
      reduced: false,
      param: true,
      setting: true,
      now: () => 0,
      galaxies: { list: [{ uid: 2, name: 'G2', count: 30, established: true, morph: 'ELLIPTICAL', size: 'GIANT' } as unknown as Galaxy] },
      galaxyWatch: { notableUids: () => [], youngestUid: () => null, chronicleView: () => undefined, firstFresh: () => first },
      holdHint: () => {},
      tourWorld: () => null,
      flyGalaxy: (uid) => {
        visits.push(uid)
      },
      select: () => {},
      clearSelection: () => {},
      cancelMotion: () => {},
      flying: () => false,
    }
    return { tour: new IdleTour(deps), visits }
  }

  test('after 10 s idle the first galaxy is flown to once, before the 30 s tour', () => {
    const { tour, visits } = rig({ uid: 2, at: 0 })
    tour.tick({ at: FIRST_IDLE_MS - 1, simTime: 0, gate: false, following: false })
    expect(visits).toEqual([])
    tour.tick({ at: FIRST_IDLE_MS, simTime: 0, gate: false, following: false })
    expect(visits).toEqual([2])
    tour.tick({ at: FIRST_IDLE_MS + 1000, simTime: 0, gate: false, following: false })
    expect(visits).toEqual([2])
  })

  test('the finale or a panel gate stops the first-galaxy fly', () => {
    const { tour, visits } = rig({ uid: 2, at: 0 })
    tour.tick({ at: FIRST_IDLE_MS, simTime: 0, gate: true, following: false })
    expect(visits).toEqual([])
  })
})

describe('subjects for subject-less rows', () => {
  test('a red giant census carries the giant star as its subject and place', () => {
    const giant = takeCensus({ count: 2, kind: [Kind.Star, Kind.Star], flags: [0, Flag.Giant], id: [10, 11], x: [1, 2], y: [4, 5] } as unknown as Parameters<typeof takeCensus>[0])
    expect(giant.giantAt).toEqual({ starId: 11, x: 2, y: 5 })
    const row = new ToastPolicy().onCensus(giant, 42)
    expect(row).toEqual([{ ...say('redGiant'), where: { subject: { kind: 'star', id: 11 }, x: 2, y: 5, time: 42 } }])
    expect(toastDraft(row[0], 42)).toMatchObject({ subject: { kind: 'star', id: 11 }, x: 2, y: 5, time: 42 })
  })

  test('a planetary system or lava toast names the system that tripped its own flag', () => {
    const toasts = new PlanetToasts(memoryStore())
    const system = { starId: 5, x: 7, y: 8 }
    const first = toasts.observe({ systemVisible: true, habitableVisible: false, lavaVisible: false, systemAt: system }, 9)
    expect(first).toEqual([{ ...say('planetarySystem'), where: { subject: { kind: 'star', id: 5 }, x: 7, y: 8, time: 9 } }])
    const lava = toasts.observe({ systemVisible: true, habitableVisible: false, lavaVisible: true, systemAt: system, lavaAt: { starId: 9, x: 1, y: 2 } }, 10)
    expect(lava).toEqual([{ ...say('lavaWorld'), where: { subject: { kind: 'star', id: 9 }, x: 1, y: 2, time: 10 } }])
  })

  test('a lava toast whose system was never identified stays subject-less', () => {
    const toasts = new PlanetToasts(memoryStore())
    expect(toasts.observe({ systemVisible: false, habitableVisible: false, lavaVisible: true }, 3)).toEqual([say('lavaWorld')])
  })
})

describe('first galaxies in one run', () => {
  test('the run that establishes several galaxies reports one batch, named by the oldest', () => {
    const galaxies = [
      { uid: 3, name: 'Velor', cx: 0, cy: 0, radius: 1, established: true },
      { uid: 4, name: 'Ashka', cx: 5, cy: 5, radius: 1, established: true },
      { uid: 5, name: 'Lumen', cx: 9, cy: 9, radius: 1, established: false },
    ] as unknown as Galaxy[]
    const tracker = { list: galaxies, born: new Map([[3, { time: 50, run: 1 }], [4, { time: 20, run: 1 }], [5, { time: 60, run: 2 }]]) }
    const spots = new GalaxySpots(tracker)
    spots.note([], 100)
    expect(spots.takeFirstBatch()).toEqual({ uid: 4, count: 2 })
    expect(spots.takeFirstBatch()).toBeNull()
    expect(spots.firstGroup()).toBe(2)
    expect(spots.firstUid()).toBe(4)
  })

  test('a batch toast names the oldest and says how many more, in one message', () => {
    const toasts = new GalaxyToasts(memoryStore(), 'u')
    const events: GalaxyEvent[] = [
      { type: 'formed', name: 'Velor', batch: 3 },
      { type: 'formed', name: 'Ashka' },
    ]
    expect(toasts.observe(events, 0, () => undefined, { name: 'Velor', more: 2 })).toEqual([{ ...say('firstGalaxies', 'Velor', 2), featured: true }])
  })

  test('a single first galaxy keeps the FIRST GALAXY card, several get FIRST GALAXIES', () => {
    expect(firstGalaxyBeat(1).title).toBe('FIRST GALAXY')
    expect(firstGalaxyBeat(4).title).toBe('FIRST GALAXIES')
  })

  test('a first card queued behind another starts as soon as that card ends', () => {
    const scheduler = new TitleScheduler()
    scheduler.request(FIRST_WORLD, 0)
    scheduler.request(firstGalaxyBeat(4), 500)
    expect(scheduler.update(0)?.beat.title).toBe('FIRST HABITABLE WORLD')
    expect(scheduler.update(TITLE_TOTAL_MS - 1)?.beat.title).toBe('FIRST HABITABLE WORLD')
    expect(scheduler.update(TITLE_TOTAL_MS)?.beat.title).toBe('FIRST GALAXIES')
  })
})
