import { FACE_LOOP, type FaceFrame } from './faces.constants'

const within = (spans: readonly (readonly [number, number])[], t: number): boolean => spans.some(([from, to]) => t >= from && t < to)

/* Which frame a living face shows at a moment; two peoples seldom breathe or blink together. */
export function frameAt(civ: number, ms: number): FaceFrame {
  const t = (ms / 1000 + civ * FACE_LOOP.stagger) % FACE_LOOP.seconds
  if (within(FACE_LOOP.twitches, t)) {
    return 'twitch'
  }
  if (within(FACE_LOOP.blinks, t)) {
    return 'blink'
  }
  return t % FACE_LOOP.breath >= FACE_LOOP.breathOut ? 'breath' : 'rest'
}
