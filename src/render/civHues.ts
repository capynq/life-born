import { CIV_HUES, HUE_ORDER } from './civInk'

/* Which hue each civ wears on the map (LB-9 C4). A hue sticks to its civ; the one rule is that no two civs in view share one. Each frame the civs in view (live, or ended with embers still showing) are checked oldest first: a civ keeps its hue unless an older civ in view already wears it, and a civ with no hue, or a clash, takes the first free hue in HUE_ORDER, preferring one no other civ holds and never its parent's while another is free. Past CIV_HUES civs in view a hue must repeat: that is counted in `overflows`. */
export class HueBook {
  private readonly hues = new Map<number, number>()
  private readonly held = new Uint16Array(CIV_HUES)
  overflows = 0
  changes = 0

  hueOf(civ: number): number {
    return this.hues.get(civ) ?? -1
  }

  release(civ: number): void {
    const hue = this.hues.get(civ)
    if (hue !== undefined) {
      this.held[hue]--
      this.hues.delete(civ)
    }
  }

  /* `civs` are the civs in view, sorted by id (oldest first). */
  assign(civs: readonly number[], parentOf: (civ: number) => number): void {
    const taken = new Uint8Array(CIV_HUES)
    const pending: number[] = []
    for (const civ of civs) {
      const hue = this.hues.get(civ)
      if (hue !== undefined && taken[hue] === 0) {
        taken[hue] = 1
      } else {
        pending.push(civ)
      }
    }
    for (const civ of pending) {
      const hue = this.pick(taken, this.hues.get(parentOf(civ)) ?? -1, civ)
      this.set(civ, hue)
      taken[hue] = 1
    }
  }

  get size(): number {
    return this.hues.size
  }

  holders(): number[] {
    return [...this.hues.keys()]
  }

  private set(civ: number, hue: number): void {
    const was = this.hues.get(civ)
    if (was === hue) {
      return
    }
    if (was !== undefined) {
      this.held[was]--
      this.changes++
    }
    this.held[hue]++
    this.hues.set(civ, hue)
  }

  private pick(taken: Uint8Array, parentHue: number, civ: number): number {
    let best = -1
    let bestScore = Infinity
    for (const hue of HUE_ORDER) {
      if (taken[hue] === 1) {
        continue
      }
      const score = (hue === parentHue ? 2 : 0) + (this.held[hue] > 0 && this.hues.get(civ) !== hue ? 1 : 0)
      if (score < bestScore) {
        best = hue
        bestScore = score
      }
      if (score === 0) {
        break
      }
    }
    if (best >= 0) {
      return best
    }
    this.overflows++
    return this.hues.get(civ) ?? HUE_ORDER[civ % CIV_HUES]
  }
}
