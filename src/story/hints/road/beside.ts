import type { Act, Cue } from '../cue'
import { AT_HAND, DOORS, NEAR, ROAD } from './road.constants'

const PLACE = new Map(ROAD.map(({ act }, n) => [act, n]))
const placeOf = (act: Act): number => PLACE.get(act) ?? ROAD.length

/* How far off, for one who chooses between things: the one that `stands` keeps its place until another is nearer by a good step, and a door comes after all else. */
export const offOf = ({ act, off = 0 }: Cue, stands: Act | null): number => off - (act === stands ? NEAR.keeps : 0) + (DOORS.has(act) ? NEAR.door : 0)

/* It is about a thing within his reach, or a step from it. */
export const isNear = ({ act, far, close }: Cue): boolean => (far !== true || close === true) && AT_HAND.has(act)

/* What he stands beside: that is told before any step of the road, the nearest first. */
export class Beside {
  /* Seconds he has stood or slowed by each. */
  private readonly by = new Map<Act, number>()
  /* The doors he has been away from: the one he has just come through is not told of. */
  private readonly left = new Set<Act>()

  /* In another place: whatever is there now he has not walked up to. */
  anew(): void {
    this.by.clear()
    this.left.clear()
  }

  /* What goes along with him, with no way to it, needs no standing. */
  step(dt: number, cues: readonly Cue[], slow: boolean): void {
    const near = cues.filter((k) => isNear(k) && k.still !== true)
    for (const act of this.by.keys()) {
      if (!near.some((k) => k.act === act)) {
        this.by.delete(act)
      }
    }
    near.forEach(({ act, off }) => this.by.set(act, slow || off === undefined ? (this.by.get(act) ?? 0) + dt : 0))
    /* While she comes down or he climbs nothing is told at all, and he has left no door. */
    if (cues.length > 0) {
      DOORS.forEach((act) => near.some((k) => k.act === act) || this.left.add(act))
    }
  }

  /* `stands` is what is told already. */
  pick(cues: readonly Cue[], open: (cue: Cue) => boolean, learned: (act: Act) => boolean, stands: Act | null): Cue | null {
    const first = (act: Act): boolean => !cues.some((k) => !learned(k.act) && placeOf(k.act) < placeOf(act))
    return cues
      .filter((k) => isNear(k) && (this.by.get(k.act) ?? 0) >= NEAR.after && (!DOORS.has(k.act) || this.left.has(k.act) || first(k.act)) && open(k))
      .sort((a, b) => offOf(a, stands) - offOf(b, stands) || placeOf(a.act) - placeOf(b.act))
      .at(0) ?? null
  }
}
