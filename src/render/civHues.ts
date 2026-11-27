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

  /* Civs out of view with no hue yet (LB-124: the rail lists every civ in its map hue) take the least-held hue that no civ in view wears, never their parent's while another is free, and among those the one furthest from the hues already held. They keep it; `assign` settles any clash once they come into view. */
  fill(civs: readonly number[], inView: ReadonlySet<number>, parentOf: (civ: number) => number): void {
    const taken = new Uint8Array(CIV_HUES)
    for (const civ of inView) {
      const hue = this.hues.get(civ)
      if (hue !== undefined) {
        taken[hue] = 1
      }
    }
    for (const civ of civs) {
      if (this.hues.has(civ)) {
        continue
      }
      const parentHue = this.hues.get(parentOf(civ)) ?? -1
      let best = HUE_ORDER[0]
      let bestScore = Infinity
      for (const hue of HUE_ORDER) {
        const score = taken[hue] * 1000 + (hue === parentHue ? 500 : 0) + this.held[hue] * 10 - this.gapOf(hue)
        if (score < bestScore) {
          best = hue
          bestScore = score
        }
      }
      this.set(civ, best)
    }
  }

  /* How far, in hue steps (at most 4), a hue sits from the nearest hue another civ holds. */
  private gapOf(hue: number): number {
    let gap = 4
    for (let d = 1; d < 4; d++) {
      if ((hue - d >= 0 && this.held[hue - d] > 0) || (hue + d < CIV_HUES && this.held[hue + d] > 0)) {
        gap = d
        break
      }
    }
    return gap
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
