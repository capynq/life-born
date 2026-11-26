import { describe, expect, test } from 'bun:test'
import { LateStory, waningRatio, type LateCards, type LateLog } from '../src/app/lateStory'
import { ageFactor } from '../src/render/starlight'
import { BIRTH_WINDOW_S, LATE_RANK, type LateStoryState } from '../src/ui/lateEras'
import { LateBeats } from '../src/ui/lateBeats'
import { Kind } from '../src/sim/bodies'
import type { FrameData } from '../src/worker/protocol'
import type { TitleBeat } from '../src/ui/titleCard'

function frameAt(time: number, massOfStar: number, count = 3): FrameData {
  const kind = new Uint8Array(count).fill(Kind.Star)
  const mass = new Float32Array(count).fill(massOfStar)
  const age = new Float32Array(count)
  return { time, count, kind, mass, age } as unknown as FrameData
}

function harness(restored?: LateStoryState): { story: LateStory; cards: TitleBeat[]; logged: string[] } {
  const cards: TitleBeat[] = []
  const logged: string[] = []
  const log: LateLog = { push: (d) => logged.push(d.pin ?? d.text) }
  const sink: LateCards = { request: (beat) => cards.push(beat) }
  const story = new LateStory({ log, toasts: { push: () => undefined, log: () => undefined, hint: () => undefined }, cards: sink, restored })
  return { story, cards, logged }
}

function waningState(): LateStoryState {
  return {
    eras: { rank: LATE_RANK.waning, peak: 1.4, peakTime: 100, reference: 1.4, riseTime: 50, halfSince: null, tenthSince: null },
    births: 4000,
    worldSeen: true,
    light: 0.9,
    lightAtWaning: 1000,
    lastTime: 500,
  }
}

describe('a save written with the half-dead counters', () => {
  test('restores with the extra keys ignored, and never writes them back', () => {
    const old = { ...waningState(), deaths: 3000, halfDeadSaid: false } as LateStoryState
    const { story, logged } = harness(old)
    story.observe({ frame: frameAt(600, 1), births: [], habitable: 1, at: 0, held: false })
    expect(logged).toEqual([])
    const state = story.exportState()
    expect(state).not.toHaveProperty('deaths')
    expect(state).not.toHaveProperty('halfDeadSaid')
  })
})

describe('starlight dims from WANING only', () => {
  test('the reference ratio is the starlight now against the starlight at WANING entry', () => {
    expect(waningRatio(500, 1000)).toBe(0.5)
    expect(waningRatio(1000, 1000)).toBe(1)
    expect(waningRatio(500, null)).toBe(1)
    expect(ageFactor(waningRatio(1000, 1000))).toBe(1)
  })

  test('before WANING the factor stays exactly 1, however the starlight changes', () => {
    const { story } = harness()
    story.observe({ frame: frameAt(10, 1), births: [], habitable: 1, at: 0, held: false })
    story.observe({ frame: frameAt(400, 4), births: [], habitable: 1, at: 1, held: false })
    expect(story.rank).toBe(0)
    expect(story.tint()).toBeNull()
  })
})

describe('late eras survive a resume', () => {
  test('a page state saved in WANING restores to WANING, with no new era card', () => {
    const { story, cards, logged } = harness(waningState())
    expect(story.rank).toBe(LATE_RANK.waning)
    for (let t = 510; t <= 500 + 2 * BIRTH_WINDOW_S; t += 10) {
      story.observe({ frame: frameAt(t, 1), births: [], habitable: 1, at: t, held: false })
    }
    expect(story.rank).toBe(LATE_RANK.waning)
    expect(cards.length).toBe(0)
    expect(logged.filter((k) => k === 'eraPeak').length).toBe(0)
  })

  test('the saved state round-trips exactly', () => {
    const state = waningState()
    const { story } = harness(state)
    expect(story.exportState()).toEqual({ ...state, beats: new LateBeats().exportState() })
    const resumed = harness(JSON.parse(JSON.stringify(story.exportState())) as LateStoryState).story
    expect(resumed.exportState()).toEqual(story.exportState())
  })

  test('an old save without the field loads, with the late story at its start', () => {
    const { story, cards } = harness(undefined)
    expect(story.rank).toBe(0)
    expect(story.exportState().worldSeen).toBe(false)
    story.observe({ frame: frameAt(10, 1), births: [], habitable: 0, at: 0, held: false })
    expect(cards.length).toBe(0)
  })

  test('the resumed peak is not re-announced: PEAK never fires again for a WANING universe', () => {
    const { story, cards } = harness(waningState())
    story.observe({ frame: frameAt(600, 1), births: [], habitable: 1, at: 1, held: false })
    expect(cards.some((c) => c.title === 'PEAK STAR BIRTH')).toBe(false)
  })
})
