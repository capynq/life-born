import { Kind } from '../sim/bodies'
import type { Galaxy } from '../galaxies/tracker'
import type { BeatGalaxy } from '../ui/lateBeats'
import type { FrameData } from '../worker/protocol'

export interface WorldCounts {
  get(starId: number): { habitable: number } | undefined
}

/* Each galaxy's live stars, habitable worlds and the age of its youngest star, read from the frame and the habitability cache the page already keeps. */
export function beatGalaxies(frame: FrameData, galaxies: readonly Galaxy[], worlds: WorldCounts): BeatGalaxy[] {
  const at = new Map<number, number>()
  for (let i = 0; i < frame.count; i++) {
    if (frame.kind[i] === Kind.Star) {
      at.set(frame.id[i], i)
    }
  }
  return galaxies.map((g) => {
    let stars = 0
    let habitable = 0
    let youngest = Number.POSITIVE_INFINITY
    for (const id of g.members) {
      const i = at.get(id)
      if (i === undefined) {
        continue
      }
      stars++
      habitable += worlds.get(id)?.habitable ?? 0
      youngest = Math.min(youngest, frame.age[i])
    }
    return { uid: g.uid, name: g.name, x: g.cx, y: g.cy, stars, habitable, youngest }
  })
}
