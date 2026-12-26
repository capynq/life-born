import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import type { Ladder } from '../src/story/station/zoom/ladder'
import type { Post } from '../src/story/station/post'
import { alongside, begun, stayOf } from './helpers/postRig'
import { standInPage, type Rig } from './helpers/storyRig'

let leavePage = (): void => undefined
beforeAll(() => {
  leavePage = standInPage()
})
afterAll(() => leavePage())

type Deed = (r: Rig, waits: (frames: number) => void) => void
const key = (code: string): Deed => (r) => r.press(code)
/* Shift pressed afresh and held till its ring has filled: the one way off. */
const leaves: Deed = (r, waits) => {
  r.press('ShiftLeft')
  r.keys.add('ShiftLeft')
  waits(45)
  r.keys.delete('ShiftLeft')
}
const DEEDS: Record<string, Deed> = {
  E: key('KeyE'), S: key('KeyS'), W: key('KeyW'), D: key('KeyD'), A: key('KeyA'), shift: key('ShiftLeft'), escape: key('Escape'), space: key('Space'), leaves,
  near: (r) => r.wheel(-2), far: (r) => r.wheel(2),
  click: (r) => {
    const { px, py } = stayOf(r).scene.flight.lens
    Object.assign(r.input, { mx: px, my: py, seen: true, clicked: true })
  },
}
const NAMES = Object.keys(DEEDS)
const GAPS = [0, 6, 30]

/* Nothing is painted and no time passes in the universe: only what the keys do is asked here. */
function rigged(): { r: Rig; post: Post; waits: (frames: number) => void; comes: (what: string, so: () => boolean, frames: number) => void } {
  const r = begun()
  const post = alongside(r)
  const now = { what: '' }
  const waits = (frames: number): void => {
    for (let k = 0; k < frames; k++) {
      r.journey.step(1 / 60)
      r.loop.now?.step(1 / 60, 0)
      if (post.out && post.berth.state !== 'held') {
        throw new Error(`he is out and she is ${post.berth.state}: ${now.what}`)
      }
    }
  }
  return {
    r, post, waits,
    comes: (what, so, frames) => {
      now.what = what
      for (let k = 0; k < frames && !so(); k++) {
        waits(1)
      }
      if (!so()) {
        throw new Error(what)
      }
    },
  }
}

describe('two presses, one soon after the other', () => {
  test.each([1, 3, 0.5])('seen at %p, never leave him where no key leads on', (z) => {
    const { r, post, waits, comes } = rigged()
    const { flight } = stayOf(r).scene
    const { whole } = flight
    const { berth } = post
    const { out } = berth.zoom as unknown as { out: Ladder }
    for (const a of NAMES) {
      for (const b of NAMES) {
        for (const gap of GAPS) {
          const what = `${a}, ${gap} frames, ${b}`
          out.put(z)
          DEEDS[a](r, waits)
          waits(gap)
          DEEDS[b](r, waits)
          waits(30)
          comes(`${what}: she is drawn in and never lies there`, () => berth.state !== 'drawn', 200)
          waits(120)
          if (whole.away) {
            r.press(berth.state === 'free' ? 'Escape' : 'KeyE')
            comes(`${what}: no key brings the view home`, () => !whole.away, 200)
          }
          if (post.out) {
            r.press('KeyE')
            comes(`${what}: E does not bring him aboard`, () => !post.out, 300)
          }
          if (berth.state === 'held') {
            r.press('KeyW')
            r.keys.add('KeyW')
            comes(`${what}: W takes her off`, () => berth.state === 'held', 1)
            waits(6)
            r.keys.delete('KeyW')
            expect([what, berth.state]).toEqual([what, 'held'])
            leaves(r, waits)
            comes(`${what}: a held Shift does not free her`, () => berth.state === 'free', 200)
          }
          comes(`${what}: free, and nothing offers to dock`, () => post.offer !== null, 200)
          r.press('KeyE')
          comes(`${what}: E does not dock her`, () => berth.state === 'held', 600)
        }
      }
    }
    expect(berth.state).toBe('held')
  }, 120000)
})
