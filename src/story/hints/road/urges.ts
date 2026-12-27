import type { Act, Cue } from '../cue'
import { NEEDS } from './road.constants'

/* One need for as long as it lasts: seconds he did nothing about it, that it is gone, how often it was told, and that its picture rests. */
interface Urge {
  idle: number
  gone: number
  told: number
  rests: number
}

/* How badly: 0 for a step of the road, 1 for what he needs soon, 2 for danger. */
export const rankOf = (cue: Cue | null): number => (cue?.need === undefined ? 0 : cue.need === 'now' ? 2 : 1)

/* What he needs badly, each from its first moment to its end. It asks for its picture whatever he has learned: what comes back later is new, and nothing of it is kept. */
export class Urges {
  private readonly all = new Map<Act, Urge>()

  step(dt: number, cues: readonly Cue[], busy: boolean): void {
    this.all.forEach((k, act) => {
      k.rests -= dt
      k.gone += dt
      if (k.gone > NEEDS.over) {
        this.all.delete(act)
      }
    })
    for (const cue of cues) {
      if (rankOf(cue) > 0) {
        const k = this.all.get(cue.act) ?? { idle: 0, gone: 0, told: 0, rests: 0 }
        k.idle = busy && cue.need === 'soon' ? 0 : k.idle + dt
        k.gone = 0
        this.all.set(cue.act, k)
      }
    }
  }

  /* Its picture may come: at once to one who does not know the act, else when he does nothing. */
  asks({ act }: Cue, knows: boolean): boolean {
    const k = this.all.get(act)
    return k !== undefined && k.rests <= 0 && (!knows || k.idle >= NEEDS.waits)
  }

  /* He did something about it. */
  met(act: Act): void {
    const k = this.all.get(act)
    if (k !== undefined) {
      Object.assign(k, { idle: 0, told: 0, rests: 0 })
    }
  }

  /* It was told and he did not follow: its picture rests, its key stays. */
  vain(act: Act): void {
    const k = this.all.get(act)
    if (k !== undefined) {
      k.told++
      k.rests = Math.min(NEEDS.most, NEEDS.rest * 2 ** (k.told - 1))
    }
  }
}
