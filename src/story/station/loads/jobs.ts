import type { Spot } from '../plans/plan'
import type { Walker } from '../walk/walker'
import { middleOf } from '../yard/plates'
import { PILE, PLATE } from '../yard/yard.constants'
import { Weld } from '../yard/weld'
import type { Yard } from '../yard/yard'

/* What there is to do with one's hands: take a plate from the hook or from the stack, set it on its seat, weld it fast. */
export type Job = 'hook' | 'pile' | 'seat' | 'gap'
export interface Work extends Spot { job: Job }

const JOBS: ReadonlySet<string> = new Set<Job>(['hook', 'pile', 'seat', 'gap'])
export const isJob = (what: string): what is Job => JOBS.has(what)

export const far = (a: Spot, b: Spot): number => Math.hypot(a.x - b.x, a.y - b.y)

/* Where one can lend a hand in a yard, and who reaches it. */
export class Jobs {
  constructor(private readonly yard: Yard) {}

  get all(): readonly Work[] {
    const { plates, crane: { plate }, leaving, how, seats } = this.yard
    if (leaving !== null && leaving.t !== null) {
      return []
    }
    if (plates.rim !== null) {
      return [{ job: 'gap', ...plates.rim.middle }]
    }
    if (plates.towed !== null) {
      return seats.map((s) => ({ job: 'seat', ...middleOf(how, s) }))
    }
    return plates.free ? [...(plate === null ? [] : [{ job: 'hook' as const, ...plate }]), { job: 'pile', x: PILE.x, y: PILE.y - 8 }] : []
  }

  /* The nearest thing to do for one who is there. */
  near(him: Spot, reach?: number): Work | null {
    const all = this.all.filter((k) => far(k, him) < (reach ?? (k.job === 'seat' || k.job === 'gap' ? PLATE.seat : PLATE.reach)))
    return all.sort((a, b) => far(a, him) - far(b, him))[0] ?? null
  }

  /* What there is to do under the pointer. */
  over(at: Spot): Work | undefined {
    return this.all.find((q) => Math.abs(q.x - at.x) < PLATE.wide + 5 && Math.abs(q.y - at.y) < (q.job === 'pile' ? 16 : PLATE.high + 12))
  }

  /* The open seat whose middle is there. */
  seatAt(at: Spot): number | null {
    return this.yard.seats.find((s) => far(middleOf(this.yard.how, s), at) < 1) ?? null
  }

  /* That very work, by its place. */
  that(job: Job, at: Spot): Work | null {
    return this.all.find((q) => q.job === job && far(q, at) < 1) ?? null
  }

  /* From where he is, with his hands or his flame. */
  reaches(k: Work, walker: Walker): boolean {
    const { rim } = this.yard.plates
    return k.job === 'gap' ? rim !== null && Weld.reaches(rim, walker) : far(k, walker.middle) < (k.job === 'seat' ? PLATE.seat : PLATE.reach)
  }
}
