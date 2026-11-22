import { jetDue } from '../features/blackHoleJets'
import { decayedFeed, holeFeed, holeSense, spinOn } from '../features/stellarSpin'
import type { Region } from '../engine/region'
import { Kind } from '../sim/bodies'
import { eddingtonRatio } from '../systems/spin'
import type { FrameData } from './protocol'

/* The frame's rotation and hole columns (LB-77): rot and rotAge as stored, so the page derives any body's rotation now with systems/spin; feed is a hole's Eddington ratio, signed by the sense of its disc, 0 for every other body; holeJet is 1 while a hole's jet is due. Reads only: nothing here creates feature state. */
export function fillSpinColumns(region: Region, frame: Pick<FrameData, 'rot' | 'rotAge' | 'feed' | 'holeJet'>): void {
  const { bodies } = region
  const n = bodies.count
  frame.rot.set(bodies.rot.subarray(0, n))
  frame.rotAge.set(bodies.rotAge.subarray(0, n))
  frame.feed.fill(0, 0, n)
  frame.holeJet.fill(0, 0, n)
  const feed = spinOn(region) ? holeFeed(region) : null
  for (let i = 0; i < n; i++) {
    if (bodies.kind[i] !== Kind.BlackHole) {
      continue
    }
    const id = bodies.id[i]
    frame.holeJet[i] = jetDue(region, id) ? 1 : 0
    if (feed !== null) {
      frame.feed[i] = holeSense(feed, id) * eddingtonRatio(decayedFeed(feed, id, region.time), bodies.mass[i])
    }
  }
}
