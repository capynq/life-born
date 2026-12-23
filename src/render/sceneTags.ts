import { Kind } from '../sim/bodies'
import type { Camera } from './camera'
import { bodyRadiusPx } from './closeup'
import { pairPoints, type PairDiscs, type PairPoints } from './pairs'
import type { BodyMarker, SystemRoster } from './sceneState'
import type { SceneTags } from './systemTag'
import type { BodyView } from './view'
import { starDiscs, type StarView } from './starDisc'

/* Clear sky kept round a bare star. */
const STAR_PAD_PX = 2

const points: PairPoints = { ax: 0, ay: 0, bx: 0, by: 0 }

/* The stars of the drawn systems as discs no tag may cover: each at the size of its plates when it has a swarm, a pair with its companion. */
export function addStarDiscs(tags: SceneTags, view: StarView & Pick<BodyView, 'kind'>, seed: number, roster: SystemRoster, camera: Camera, t: number, plates: ReadonlyMap<number, BodyMarker>): void {
  for (let k = 0; k < roster.count; k++) {
    const sys = roster.slots[k]
    const discs: PairDiscs | null = view.kind[sys.index] === Kind.Star ? starDiscs(view, sys.index, camera.zoom, seed, sys.pair) : null
    const body = bodyRadiusPx(discs?.a ?? sys.base, camera.zoom) + STAR_PAD_PX
    let r = Math.max(body, plates.get(sys.id)?.px ?? 0)
    if (sys.pair !== null && discs !== null) {
      const other = bodyRadiusPx(discs.b, camera.zoom) + STAR_PAD_PX
      pairPoints(sys.pair, sys.sx, sys.sy, camera.zoom, t, discs, points)
      if (sys.pair.regime === 'close') {
        r = Math.max(r, Math.hypot(points.bx - sys.sx, points.by - sys.sy) + other, Math.hypot(points.ax - sys.sx, points.ay - sys.sy) + body)
      } else {
        tags.discs.push({ x: points.bx, y: points.by, r: other })
      }
    }
    tags.discs.push({ x: sys.sx, y: sys.sy, r })
  }
}
