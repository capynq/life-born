import { Kind } from '../sim/bodies'
import type { Camera } from './camera'
import { bodyRadiusPx } from './closeup'
import { pairNowOf, placePair } from './pairNow'
import type { BodyMarker, SystemRoster } from './sceneState'
import type { SceneTags } from './systemTag'
import type { BodyView } from './view'
import { starDiscs, starReachPx, type StarView } from './starDisc'

/* Clear sky kept round a bare star. */
const STAR_PAD_PX = 2

/* The stars of the drawn systems as discs no tag may cover: each at the size of its plates when it has a swarm, a close pair as one, the companion of any other where it is. */
export function addStarDiscs(tags: SceneTags, view: StarView & Pick<BodyView, 'kind'>, seed: number, roster: SystemRoster, camera: Camera, t: number, plates: ReadonlyMap<number, BodyMarker>): void {
  const { zoom } = camera
  for (let k = 0; k < roster.count; k++) {
    const sys = roster.slots[k]
    const star = view.kind[sys.index] === Kind.Star
    let r = Math.max(bodyRadiusPx(star ? starDiscs(view, sys.index, zoom, seed, sys.pair).a : sys.base, zoom) + STAR_PAD_PX, plates.get(sys.id)?.px ?? 0)
    const now = star && sys.pair !== null ? pairNowOf(view, sys.index, sys.id, zoom, seed, t) : null
    if (now !== null && placePair(now, view, sys.index, zoom, seed)) {
      const { places } = now
      if (now.pair.regime === 'close') {
        r = Math.max(r, starReachPx(view, sys.index, zoom, seed) + STAR_PAD_PX)
      } else {
        tags.discs.push({ x: sys.sx + (places.bx - places.ax) * zoom, y: sys.sy + (places.by - places.ay) * zoom, r: now.reach.b + STAR_PAD_PX })
      }
    }
    tags.discs.push({ x: sys.sx, y: sys.sy, r })
  }
}
