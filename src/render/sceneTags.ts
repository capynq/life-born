import type { Camera } from './camera'
import { bodyRadiusPx } from './closeup'
import { pairPoints, type PairPoints } from './pairs'
import type { BodyMarker, SystemRoster } from './sceneState'
import type { SceneTags } from './systemTag'

/* Clear sky kept round a bare star. */
const STAR_PAD_PX = 2
const COMPANION_PX = 3

const points: PairPoints = { ax: 0, ay: 0, bx: 0, by: 0 }

/* The stars of the drawn systems as discs no tag may cover: each at the size of its plates when it has a swarm, a pair with its companion. */
export function addStarDiscs(tags: SceneTags, roster: SystemRoster, camera: Camera, t: number, plates: ReadonlyMap<number, BodyMarker>): void {
  for (let k = 0; k < roster.count; k++) {
    const sys = roster.slots[k]
    const body = bodyRadiusPx(sys.base, camera.zoom) + STAR_PAD_PX
    let r = Math.max(body, plates.get(sys.id)?.px ?? 0)
    if (sys.pair !== null) {
      pairPoints(sys.pair, sys.sx, sys.sy, camera.zoom, t, points)
      if (sys.pair.regime === 'close') {
        r = Math.max(r, Math.hypot(points.bx - sys.sx, points.by - sys.sy) + body)
      } else {
        tags.discs.push({ x: points.bx, y: points.by, r: COMPANION_PX + STAR_PAD_PX })
      }
    }
    tags.discs.push({ x: sys.sx, y: sys.sy, r })
  }
}
