import { lieOn } from './lieOn'
import { NO_ID, type Thing } from './load'
import { isStrewn, isWorldly } from './strewn'

/* What he set down lies where he let go of it while she flies on over the edge of the ground. What is one on its whole world is kept with the finds. */
export class Left {
  private lies: { spot: number; thing: Thing }[] = []

  /* Those of them that are his own. */
  get hers(): Thing[] {
    return this.lies.map((k) => k.thing).filter((k) => k.id === NO_ID)
  }

  /* Whether one of that number lies on another ground. */
  has(id: number): boolean {
    return this.lies.some((k) => k.thing.id === id)
  }

  keep(spot: number, things: readonly Thing[]): void {
    this.lies.push(...things.filter((k) => (k.laid === true && !isStrewn(k.id)) || k.id === NO_ID).map((thing) => ({ spot, thing: { ...thing, air: null } })))
  }

  /* What of it lies on the ground about a spot, there again for good. A thing that was found has its number on its own ground alone, but for one that is the same on its whole world. */
  on(spot: number): Thing[] {
    const here = this.lies.flatMap((k) => {
      const at = lieOn(k.spot, k.thing, spot)
      return at !== null && (k.thing.id === NO_ID || isWorldly(k.thing.id) || k.spot === spot) ? [{ k, thing: { ...k.thing, ...at } }] : []
    })
    const taken = new Set(here.map((q) => q.k))
    this.lies = this.lies.filter((k) => !taken.has(k))
    return here.map((q) => q.thing)
  }

  /* All that is his, given up here. */
  gather(): Thing[] {
    const { hers } = this
    this.lies = []
    return hers
  }
}
