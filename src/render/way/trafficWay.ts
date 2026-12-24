import { ERA_SPEED_PX, AIR_SPEED_PX, LADDER, LANE_SPEED } from '../worldTraffic.constants'
import type { TrafficLink, TrafficPlan } from '../worldTrafficPlan'
import { MARK_IN_S, MARK_OUT_S, MARK_WAIT_S } from './way.constants'
import { WayPace, wayClock } from './wayClock'

const RUNGS = LADDER[LADDER.length - 1]

/* A road, a sea lane or an air route with the marks on it: how far they have come (`base`, in ways, and `rate` for each unit of the traffic's angle) and how much of each is there, 0 to 1. */
export interface LiveLink {
  link: TrafficLink
  base: number
  rate: number
  want: number
  there: Float32Array
}

const keyOf = (l: TrafficLink): number => (Math.min(l.a, l.b) * 65536 + Math.max(l.a, l.b)) * 2 + (l.lane ? 1 : 0)

/* The marks on a world's ways from one plan to the next (LB-142). Those on a way that is still there go on from where they are, whatever their new pace; those of a way that is gone go on along it as they fade; new ones come in once their road has grown. A plan that lands while the clock stands or under reduced motion is shown whole at once, its marks still where they were; the first plan, one of another record and one met after a while away start anew. */
export class TrafficWay {
  roads: LiveLink[] = []
  air: LiveLink[] = []
  private readonly pace = new WayPace()
  private plan: TrafficPlan | null = null
  private at = 0
  moving = false

  follow(plan: TrafficPlan, angle: number): void {
    const last = this.plan
    const jumps = this.pace.jumps()
    const anew = last === null || last.rec !== plan.rec || this.pace.away
    const settles = anew || jumps || (last !== plan && wayClock.stands) || (this.moving && this.pace.held())
    if (last !== plan || (settles && this.moving)) {
      this.roads = takenOver(anew ? [] : this.roads, plan.links, angle, settles, (l) => ERA_SPEED_PX[plan.era] * (l.lane ? LANE_SPEED : 1))
      this.air = takenOver(anew ? [] : this.air, plan.air, angle, settles, () => AIR_SPEED_PX)
      this.moving = !settles
      this.pace.span()
    }
    this.plan = plan
    this.step(wayClock.now - this.at)
    this.at = wayClock.now
  }

  private step(dt: number): void {
    if (!this.moving || dt <= 0) {
      return
    }
    this.moving = false
    for (const live of [...this.roads, ...this.air]) {
      const { there, want } = live
      for (let k = 0; k < RUNGS; k++) {
        const goal = k < want ? 1 : 0
        there[k] = goal === 1 ? Math.min(1, there[k] + dt / MARK_IN_S) : Math.max(0, there[k] - dt / MARK_OUT_S)
        this.moving ||= there[k] !== goal
      }
    }
    const stays = ({ want, there }: LiveLink): boolean => want > 0 || there.some((v) => v > 0)
    this.roads = this.roads.filter(stays)
    this.air = this.air.filter(stays)
  }
}

/* The ways of a new plan, each with the marks it already had (and the end they set out from, whichever town is the first of the pair now), then the ones that are gone. `whole`: the new marks are all there and the gone ones dropped. */
function takenOver(old: readonly LiveLink[], links: readonly TrafficLink[], angle: number, whole: boolean, speedOf: (l: TrafficLink) => number): LiveLink[] {
  const left = new Map(old.map((live) => [keyOf(live.link), live]))
  const now = links.map((link): LiveLink => {
    const key = keyOf(link)
    const rate = speedOf(link) / link.arc
    const live = left.get(key)
    const fresh = (absent: number): Float32Array => Float32Array.from({ length: RUNGS }, (_, k) => (k >= link.marks ? 0 : absent))
    if (live === undefined) {
      return { link, base: 0, rate, want: link.marks, there: fresh(whole ? 1 : -MARK_WAIT_S / MARK_IN_S) }
    }
    left.delete(key)
    return { ...live, base: live.base + angle * (live.rate - rate), rate, want: link.marks, there: whole ? fresh(1) : live.there }
  })
  if (whole) {
    return now
  }
  return [...now, ...[...left.values()].map((live) => ({ ...live, want: 0 }))]
}
