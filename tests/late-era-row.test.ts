import { describe, expect, test } from 'bun:test'
import { LateStory } from '../src/app/lateStory'
import { BIRTH_WINDOW_S, PEAK_HOLD_S } from '../src/ui/lateEras'
import { Kind } from '../src/sim/bodies'
import { say } from '../src/ui/messages'
import type { FeedDraft } from '../src/ui/feedTypes'
import type { FeedRecord } from '../src/worker/feed'
import type { FrameData } from '../src/worker/protocol'

function frameAt(time: number): FrameData {
  const kind = new Uint8Array(1).fill(Kind.Star)
  return { time, epochTime: time, count: 1, kind, mass: new Float32Array(1).fill(1), age: new Float32Array(1) } as unknown as FrameData
}

function born(n: number, time: number): FeedRecord[] {
  return Array.from({ length: n }, () => ({ type: 'starBorn', time, subjectId: 1, otherId: -1, x: 0, y: 0, value: 1 }) as FeedRecord)
}

describe('the peak row goes in when the HUD era switches', () => {
  function drive(): { drafts: FeedDraft[]; switchedAt: number; peakAt: number } {
    const drafts: FeedDraft[] = []
    const story = new LateStory({
      log: { push: (d) => drafts.push(d) },
      toasts: { push: () => undefined, log: () => undefined, hint: () => undefined },
      cards: { request: () => undefined },
    })
    const step = 10
    let peakAt = -1
    let switchedAt = -1
    for (let t = step; t < 40 * BIRTH_WINDOW_S && switchedAt < 0; t += step) {
      const rate = t < 8 * BIRTH_WINDOW_S ? 1 + t / BIRTH_WINDOW_S : 9 - 0.001 * (t / BIRTH_WINDOW_S)
      if (peakAt < 0 && t >= 8 * BIRTH_WINDOW_S) {
        peakAt = t
      }
      story.observe({ frame: frameAt(t), births: born(Math.round((rate * step) / 10), t), habitable: 1, at: t, held: false })
      if (story.rank > 0) {
        switchedAt = t
      }
    }
    return { drafts, switchedAt, peakAt }
  }

  test('the row is dated at the switch, and its text gives the earlier peak', () => {
    const { drafts, switchedAt, peakAt } = drive()
    const peak = drafts.find((d) => d.pin === 'eraPeak')
    expect(peak).toBeDefined()
    expect(peak?.time).toBe(switchedAt)
    expect(switchedAt - peakAt).toBeGreaterThanOrEqual(PEAK_HOLD_S - 20)
    expect(peak?.text).toContain('Star birth has peaked · fastest at')
  })

  test('without an earlier turning point the plain text stays', () => {
    expect(say('eraPeak').text).toContain('new stars form at their fastest')
  })
})
