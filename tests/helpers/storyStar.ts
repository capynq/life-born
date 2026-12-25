import { findCradle } from '../../src/features/acts/cradle'
import type { FrameData } from '../../src/worker/protocol'
import type { Found } from '../../src/story/start/cradle'
import { starFactsAt } from '../../src/story/system/starFacts'
import { ringSpecFor } from '../../src/surface/rings'
import { storySystemOf, type StorySystem } from '../../src/story/system/storySystem'
import { FIXTURE_600, openSave } from './civSim'
import type { SimHost } from '../../src/worker/simHost'

/* A committed universe of seed 2 at age 600, as the page would get it. */
export function openAge600(): { host: SimHost; frame: FrameData; seed: number } {
  const host = openSave(FIXTURE_600)
  return { host, frame: host.snapshot(0).frame, seed: host.region.seed }
}

/* The first star Story would choose there. */
export function firstStar(frame: FrameData, seed: number): Found {
  const cradle = findCradle(frame, seed)
  if (cradle === null) {
    throw new Error('no star with a cold or wet world')
  }
  return { cradle, facts: starFactsAt(frame, seed, frame.id.subarray(0, frame.count).indexOf(cradle.hostId)), since: frame.time }
}

export const flownSystem = (found: Found): StorySystem => storySystemOf(found.facts, (p) => ringSpecFor(p.spec, p.state.cls)?.outer ?? 0)
