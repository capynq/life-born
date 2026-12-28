import type { Place } from '../../flight/point/paintPlaces'
import type { Faults } from '../faults/faults'
import type { Spot } from '../plans/plan'
import type { Walker } from '../walk/walker'
import { middleOf } from '../yard/plates'
import { PILE, PLATE } from '../yard/yard.constants'
import { Weld } from '../yard/weld'
import type { Yard } from '../yard/yard'
import { DEEDS, type Deed } from '../within/deeds/deeds.constants'
import { Deeds, type Seek } from '../within/deeds/deeds'

/* What there is to do with one's hands: take a plate from the hook or from the stack, set it on its seat, weld it fast; and in the rooms all there is for one who is a guest. */
export type Job = 'hook' | 'pile' | 'seat' | 'gap' | Deed
export interface Work extends Spot { job: Job; under?: number; off?: number }

const JOBS: ReadonlySet<string> = new Set<string>(['hook', 'pile', 'seat', 'gap', ...DEEDS])
export const isJob = (what: string): what is Job => JOBS.has(what)

/* Which act of the hints each of them is. */
export type Handy = 'take' | 'give' | 'scoop' | 'set' | 'weld'
export const SHOWS: Readonly<Record<Job, Handy>> = { hook: 'take', pile: 'take', seat: 'set', gap: 'weld', lamp: 'take', water: 'scoop', pick: 'take', give: 'give', greet: 'give', wheel: 'take', ball: 'take', leak: 'weld', drop: 'give', hole: 'weld', slab: 'set', haul: 'give' }
/* For the torch, not for the hand. */
export const byFlame = (what: string): boolean => what === 'gap' || what === 'leak' || what === 'hole'
/* What is within his reach there and wants a flame: the leak, a gap, or what is torn. */
export const forTorch = (yard: Yard | null, faults: Faults | null, walker: Walker): boolean => yard?.home.burns(walker.middle) === true || yard?.there('gap', walker.middle) === true || (faults?.torn(walker) ?? null) !== null
export const isDeed = (job: string): job is Deed => DEEDS.has(job)

export const far = (a: Spot, b: Spot): number => Math.hypot(a.x - b.x, a.y - b.y)

/* Where one can lend a hand in a yard, and who reaches it. */
export class Jobs {
  constructor(private readonly yard: Yard) {}

  /* While he is in the rooms, what there is to do in there is all. */
  private get deeds(): Deeds | null {
    const { home } = this.yard
    return home.lives ? home.deeds : null
  }

  get all(): readonly Work[] {
    if (this.deeds !== null) {
      return this.deeds.all
    }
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
  near(him: Spot, seek: Seek): Work | null {
    if (this.deeds !== null) {
      return this.deeds.near(him, seek)
    }
    const { reach, only } = seek
    const all = this.all.filter((k) => (only === undefined || k.job === only) && far(k, him) < (reach ?? (k.job === 'seat' || k.job === 'gap' ? PLATE.seat : PLATE.reach)))
    return all.sort((a, b) => far(a, him) - far(b, him))[0] ?? null
  }

  /* What there is to do under the pointer. */
  over(at: Spot): Work | undefined {
    if (this.deeds !== null) {
      return this.deeds.over(at)
    }
    return this.all.find((q) => Math.abs(q.x - at.x) < PLATE.wide + 5 && Math.abs(q.y - at.y) < (q.job === 'pile' ? 16 : PLATE.high + 12))
  }

  /* What his hand would do in the rooms where he stands, to be seen by its light. */
  ring(him: Spot): Place | undefined {
    const k = this.deeds === null ? null : this.yard.near(him)
    return k === null || k.job === 'drop' ? undefined : { x: k.x, y: k.y }
  }

  /* Where he goes for it. */
  stand(k: Work): Spot {
    return isDeed(k.job) ? Deeds.stand({ ...k, job: k.job }) : { x: k.x, y: k.job === 'pile' ? PILE.y : this.yard.how.ridge(k.x) }
  }

  /* The open seat whose middle is there. */
  seatAt(at: Spot): number | null {
    return this.yard.seats.find((s) => far(middleOf(this.yard.how, s), at) < 1) ?? null
  }

  /* That very work, by its place. */
  that(job: Job, at: Spot): Work | null {
    if (this.deeds !== null && isDeed(job)) {
      return this.deeds.that(job, at)
    }
    return this.all.find((q) => q.job === job && far(q, at) < 1) ?? null
  }

  /* From where he is, with his hands or his flame. */
  reaches(k: Work, walker: Walker): boolean {
    if (this.deeds !== null && isDeed(k.job)) {
      return this.deeds.reaches({ ...k, job: k.job }, walker.middle)
    }
    const { rim } = this.yard.plates
    return k.job === 'gap' ? rim !== null && Weld.reaches(rim, walker) : far(k, walker.middle) < (k.job === 'seat' ? PLATE.seat : PLATE.reach)
  }
}
