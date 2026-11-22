import { describe, expect, test } from 'bun:test'
import { LateStory } from '../src/app/lateStory'
import { beatGalaxies } from '../src/app/lateBeatInput'
import {
  GALAXY_PASS_S,
  GALAXY_QUIET_S,
  GALAXY_ZERO_HOLD_S,
  GYR_S,
  HALF_WORLDS_HOLD_S,
  LAST_STAR_FLOOR_S,
  LAST_WORLD_HOLD_S,
  LateBeats,
  type BeatEvent,
  type BeatGalaxy,
} from '../src/ui/lateBeats'
import { LATE_PINS, LATE_RANK } from '../src/ui/lateEras'
import { PIN_TITLE } from '../src/ui/calendar'
import { FeedLog } from '../src/ui/feedLog'
import { storyKeep, storyKindOf } from '../src/ui/storyRules'
import { keptToast } from '../src/ui/toastKeep'
import { observedToasts } from '../src/ui/toastPolicy'
import { Kind } from '../src/sim/bodies'
import type { FeedDraft } from '../src/ui/feedTypes'
import type { Message } from '../src/ui/messages'
import type { FeedRecord } from '../src/worker/feed'
import type { FrameData } from '../src/worker/protocol'
import type { Galaxy } from '../src/galaxies/tracker'

function step(beats: LateBeats, time: number, over: { rank?: number; habitable?: number; births?: number[]; galaxies?: BeatGalaxy[] } = {}): BeatEvent[] {
  return beats.observe({ time, rank: over.rank ?? LATE_RANK.waning, habitable: over.habitable ?? 0, births: over.births ?? [], galaxies: () => over.galaxies ?? [] })
}

function run(beats: LateBeats, from: number, to: number, every: number, over: Parameters<typeof step>[2] = {}): BeatEvent[] {
  const out: BeatEvent[] = []
  for (let t = from; t <= to; t += every) {
    out.push(...step(beats, t, over))
  }
  return out
}

describe('the last star born', () => {
  test('it waits out a quiet stretch, fires once at the time of the last birth, and a later birth does not repeat it', () => {
    const beats = new LateBeats()
    for (let t = 0; t <= 1000; t += 5) {
      step(beats, t, { births: [t] })
    }
    expect(run(beats, 1005, 1000 + LAST_STAR_FLOOR_S - 10, 5)).toEqual([])
    const fired = run(beats, 1000 + LAST_STAR_FLOOR_S - 5, 1000 + LAST_STAR_FLOOR_S + 20, 5)
    expect(fired).toEqual([{ scope: 'universe', beat: 'lastStar', time: 1000 }])
    expect(step(beats, 5000, { births: [4990] })).toEqual([])
    expect(run(beats, 5000, 20000, 50)).toEqual([])
  })

  test('a long gap seen since WANING raises the bar: three times the longest gap, not just two Gyr', () => {
    const beats = new LateBeats()
    step(beats, 0, { births: [0] })
    step(beats, 1000, { births: [1000] })
    expect(run(beats, 1010, 1000 + 3 * 1000 - 20, 10)).toEqual([])
    expect(run(beats, 3980, 4020, 10).map((e) => e.beat)).toEqual(['lastStar'])
  })

  test('it never fires before WANING, however quiet', () => {
    const beats = new LateBeats()
    step(beats, 0, { births: [0], rank: LATE_RANK.peak })
    expect(run(beats, 10, 4 * LAST_STAR_FLOOR_S, 20, { rank: LATE_RANK.peak })).toEqual([])
  })
})

describe('half the habitable worlds, and the last one', () => {
  function series(beats: LateBeats, plan: [number, number][]): BeatEvent[] {
    const out: BeatEvent[] = []
    for (const [t, habitable] of plan) {
      out.push(...step(beats, t, { habitable }))
    }
    return out
  }

  test('half is counted from a held peak and fires at its onset; a one-sample spike does not set the bar', () => {
    const beats = new LateBeats()
    const plan: [number, number][] = []
    for (let t = 0; t <= 400; t += 10) {
      plan.push([t, t === 200 ? 400 : 100])
    }
    for (let t = 410; t <= 700; t += 10) {
      plan.push([t, 100 - Math.min(60, (t - 400) / 2)])
    }
    const out = series(beats, plan)
    expect(out.map((e) => e.beat)).toEqual(['halfWorlds'])
    const onset = plan.find(([, h]) => h <= 50)?.[0] ?? -1
    expect(out[0].time).toBe(onset)
    expect(out[0].time).toBeLessThan(onset + HALF_WORLDS_HOLD_S)
  })

  test('a dip below half that recovers inside the hold resets it', () => {
    const beats = new LateBeats()
    run(beats, 0, 300, 10, { habitable: 100 })
    expect(run(beats, 310, 350, 10, { habitable: 40 })).toEqual([])
    expect(run(beats, 360, 380, 10, { habitable: 80 })).toEqual([])
    expect(run(beats, 390, 390 + HALF_WORLDS_HOLD_S - 20, 10, { habitable: 40 })).toEqual([])
  })

  test('the last world fires after a Gyr at zero, once, and not for a world count that only flickers to zero', () => {
    const beats = new LateBeats()
    run(beats, 0, 300, 10, { habitable: 60 })
    expect(run(beats, 310, 330, 10, { habitable: 0 })).toEqual([])
    run(beats, 340, 400, 10, { habitable: 3 })
    const out = run(beats, 410, 410 + LAST_WORLD_HOLD_S + 40, 10, { habitable: 0 })
    expect(out.filter((e) => e.beat === 'lastWorld')).toEqual([{ scope: 'universe', beat: 'lastWorld', time: 410 }])
    expect(run(beats, 5000, 6000, 100, { habitable: 0 })).toEqual([])
  })

  test('a universe that never had twenty worlds has no half and no last', () => {
    const beats = new LateBeats()
    run(beats, 0, 300, 10, { habitable: 12 })
    expect(run(beats, 310, 310 + 3 * GYR_S, 10, { habitable: 0 })).toEqual([])
  })
})

describe('a galaxy lasts, as Story rows', () => {
  const galaxy = (over: Partial<BeatGalaxy> = {}): BeatGalaxy => ({ uid: 1, name: 'Velor', x: 5, y: 6, stars: 40, habitable: 6, youngest: 10, ...over })

  function pass(beats: LateBeats, time: number, g: BeatGalaxy[]): BeatEvent[] {
    return step(beats, time, { galaxies: g })
  }

  test('a galaxy that stops forming stars gets one row, stamped at its last birth', () => {
    const beats = new LateBeats()
    expect(pass(beats, 1000, [galaxy({ youngest: 20 })])).toEqual([])
    const out: BeatEvent[] = []
    for (let t = 1000 + GALAXY_PASS_S; t <= 1000 + GALAXY_QUIET_S + 200; t += GALAXY_PASS_S) {
      out.push(...pass(beats, t, [galaxy({ youngest: 20 + (t - 1000) })]))
    }
    expect(out.filter((e) => e.beat === 'lastBirth')).toHaveLength(1)
    expect(out.find((e) => e.beat === 'lastBirth')?.time).toBe(980)
  })

  test('a young star joining resets the quiet clock, and a small galaxy never counts', () => {
    const beats = new LateBeats()
    pass(beats, 0, [galaxy({ youngest: 5 })])
    expect(pass(beats, 1500, [galaxy({ youngest: 10 })])).toEqual([])
    expect(pass(beats, 1490 + GALAXY_QUIET_S - 30, [galaxy({ youngest: GALAXY_QUIET_S - 30 })])).toEqual([])
    const fired = pass(beats, 1490 + GALAXY_QUIET_S + 30, [galaxy({ youngest: GALAXY_QUIET_S + 30 })])
    expect(fired.map((e) => [e.beat, e.time])).toEqual([['lastBirth', 1490]])
    const small = new LateBeats()
    expect(pass(small, 5 * GALAXY_QUIET_S, [galaxy({ stars: 4, youngest: 4 * GALAXY_QUIET_S })])).toEqual([])
  })

  test('a galaxy loses its last habitable world only after a held zero, and never if it never had three', () => {
    const beats = new LateBeats()
    pass(beats, 0, [galaxy({ habitable: 6 })])
    expect(pass(beats, 100, [galaxy({ habitable: 0 })])).toEqual([])
    const out: BeatEvent[] = []
    for (let t = 130; t <= 100 + GALAXY_ZERO_HOLD_S + 100; t += GALAXY_PASS_S) {
      out.push(...pass(beats, t, [galaxy({ habitable: 0, youngest: t })]))
    }
    expect(out.filter((e) => e.beat === 'lastWorld')).toEqual([{ scope: 'galaxy', beat: 'lastWorld', time: 100, galaxy: expect.anything() }])
    const poor = new LateBeats()
    pass(poor, 0, [galaxy({ habitable: 2 })])
    expect(pass(poor, 100 + GALAXY_ZERO_HOLD_S + 10, [galaxy({ habitable: 0 })]).filter((e) => e.beat === 'lastWorld')).toEqual([])
  })

  test('a galaxy that merges away or disperses is dropped, not read as dead', () => {
    const beats = new LateBeats()
    pass(beats, 0, [galaxy({ habitable: 6 })])
    pass(beats, GALAXY_PASS_S, [])
    expect(beats.exportState().galaxies).toEqual([])
    expect(pass(beats, 4 * GYR_S, [galaxy({ uid: 2, habitable: 5, youngest: 5 })])).toEqual([])
  })
})

describe('late beats survive a resume', () => {
  test('state round-trips through JSON mid-hold, and a resumed run does not re-announce what was said', () => {
    const beats = new LateBeats()
    run(beats, 0, 300, 10, { habitable: 100 })
    const half = run(beats, 310, 310 + HALF_WORLDS_HOLD_S + 20, 10, { habitable: 40 })
    expect(half.map((e) => e.beat)).toEqual(['halfWorlds'])
    const mid = new LateBeats()
    run(mid, 0, 300, 10, { habitable: 100 })
    run(mid, 310, 330, 10, { habitable: 40 })
    const copy = new LateBeats(JSON.parse(JSON.stringify(mid.exportState())))
    expect(copy.exportState()).toEqual(mid.exportState())
    expect(run(copy, 340, 480, 10, { habitable: 40 }).map((e) => e.beat)).toEqual(['halfWorlds'])
    const after = new LateBeats(JSON.parse(JSON.stringify(beats.exportState())))
    expect(run(after, 600, 3000, 10, { habitable: 40 })).toEqual([])
  })
})

describe('the beats reach the player', () => {
  const FRAME = { time: 5000, count: 1, kind: new Uint8Array([Kind.Star]), age: new Float32Array([1]), mass: new Float32Array([1]) } as unknown as FrameData

  function story(): { story: LateStory; pushed: FeedDraft[]; toasts: Message[] } {
    const pushed: FeedDraft[] = []
    const toasts: Message[] = []
    const late = new LateStory({
      log: { push: (d) => pushed.push(d) },
      toasts: { push: (m) => void toasts.push(...m), log: () => undefined, hint: () => undefined },
      cards: { request: () => undefined },
      restored: {
        eras: { rank: LATE_RANK.waning, peak: 1, peakTime: 0, reference: 1, riseTime: 0, halfSince: null, tenthSince: null },
        births: 0,
        deaths: 0,
        halfDeadSaid: false,
        worldSeen: true,
        light: 1,
        lightAtWaning: 1,
        lastTime: 0,
      },
    })
    return { story: late, pushed, toasts }
  }

  test('the universe-wide lasts are pinned rows and shown toasts, with a Timeline title each', () => {
    const { story: late, pushed, toasts } = story()
    const born: FeedRecord = { type: 'starBorn', time: 4000, subjectId: 1, otherId: -1, x: 0, y: 0, value: 1 }
    late.observe({ frame: { ...FRAME, time: 4000 } as FrameData, births: [born], habitable: 0, at: 0, held: false })
    late.observe({ frame: { ...FRAME, time: 4000 + LAST_STAR_FLOOR_S + 10 } as FrameData, births: [], habitable: 0, at: 1, held: false })
    expect(pushed.map((d) => d.pin)).toEqual(['lastStar'])
    expect(pushed[0].time).toBe(4000)
    expect(toasts.map((m) => m.key)).toEqual(['lastStar'])
    expect(keptToast(toasts[0])).toBe(true)
    const shown: string[] = []
    const sink = observedToasts({ push: (texts) => void shown.push(...texts) }, () => undefined, () => false)
    sink.push(toasts)
    expect(shown).toEqual([toasts[0].text])
    expect(LATE_PINS.has('lastStar') && LATE_PINS.has('halfWorlds') && LATE_PINS.has('lastWorld')).toBe(true)
    expect(PIN_TITLE.lastStar).toBe('The last star is born')
    const log = new FeedLog()
    expect(log.push(pushed[0]).pinned).toBe(true)
  })

  test('a galaxy last is a Story row without a toast or a pin, and the log never evicts it', () => {
    const { story: late, pushed, toasts } = story()
    const g: BeatGalaxy = { uid: 3, name: 'Velor', x: 1, y: 2, stars: 30, habitable: 5, youngest: 4 }
    late.observe({ frame: FRAME, births: [], habitable: 0, at: 0, held: false, galaxies: () => [g] })
    late.observe({ frame: { ...FRAME, time: 5000 + GALAXY_PASS_S + GALAXY_ZERO_HOLD_S + 5 } as FrameData, births: [], habitable: 0, at: 1, held: false, galaxies: () => [{ ...g, habitable: 0, youngest: 4 }] })
    late.observe({ frame: { ...FRAME, time: 5000 + GALAXY_PASS_S + 2 * GALAXY_ZERO_HOLD_S + 40 } as FrameData, births: [], habitable: 0, at: 2, held: false, galaxies: () => [{ ...g, habitable: 0, youngest: 4 }] })
    const rows = pushed.filter((d) => d.story === true)
    expect(rows.map((d) => d.text)).toEqual(['Velor loses its last habitable world'])
    expect(rows[0].pin).toBeUndefined()
    expect(toasts).toEqual([])
    const log = new FeedLog(3)
    const entry = log.push(rows[0])
    for (let i = 0; i < 6; i++) {
      log.push({ tier: 'routine', text: `r${i}`, time: i, subject: { kind: 'none', id: -1 }, source: 'sim' })
      log.push({ tier: 'notable', text: `n${i}`, time: i, subject: { kind: 'none', id: -1 }, source: 'sim' })
    }
    expect(log.entries.some((e) => e.id === entry.id)).toBe(true)
    expect(storyKeep(entry, () => false)).toBe(true)
    expect(storyKindOf(entry, () => false)).toBe('rare')
  })

  test('a late state saved before the beats existed still loads', () => {
    const { story: late } = story()
    expect(late.exportState().beats?.said).toEqual([])
  })
})

describe('the page reads each galaxy from the frame', () => {
  test('stars, habitable worlds and the youngest star age per galaxy', () => {
    const frame = { count: 4, id: new Int32Array([1, 2, 3, 4]), kind: new Uint8Array([Kind.Star, Kind.Star, Kind.WhiteDwarf, Kind.Star]), age: new Float32Array([50, 9, 1, 400]) } as unknown as FrameData
    const galaxies = [{ uid: 7, name: 'Velor', cx: 1, cy: 2, members: new Set([1, 2, 3]) }, { uid: 8, name: 'Ashka', cx: 3, cy: 4, members: new Set([4]) }] as unknown as Galaxy[]
    const out = beatGalaxies(frame, galaxies, { get: (id) => ({ habitable: id === 1 ? 2 : 1 }) })
    expect(out).toEqual([
      { uid: 7, name: 'Velor', x: 1, y: 2, stars: 2, habitable: 3, youngest: 9 },
      { uid: 8, name: 'Ashka', x: 3, y: 4, stars: 1, habitable: 1, youngest: 400 },
    ])
  })
})
