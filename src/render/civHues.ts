import { CIV_HUES, CIV_INK_HEX, fillInk, HUE_ORDER, INK_BASE } from './civInk'

/* Which hue each civ wears on the map, the rail, the banners and its globe (LB-9 C4, LB-124). A civ keeps its hue for good, so a colour never changes under the player; the rule is that a civ takes the hue that looks most unlike its neighbours'. Each frame a civ in view (live, or ended with embers still showing) with no hue yet takes the free hue farthest (by FAR, a distance between the fill inks as the eye sees them) from the hues in view, never its parent's while another is free; a civ out of view takes one by the same rule against its peers (the civs of its galaxy). Two civs in view that wear one hue (more civs than hues, or two galaxies' civs met) keep it: each such meeting is counted in `overflows`. Every civ also takes a texture (PATTERNS) with its hue: the first one no neighbour of that hue wears (its galaxy's civs and the civs in view), so two neighbours share hue and texture only once all PATTERNS of a hue are taken; like the hue it is kept for the civ's life (a merger that brings two equal looks together keeps both: stability wins over uniqueness), and like the hue it is not saved, so a reload hands both out afresh by the same rule. */

export const PATTERNS = 4

function labOf(hex: string): [number, number, number] {
  const lin = (v: number): number => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
  const r = lin(parseInt(hex.slice(1, 3), 16) / 255)
  const g = lin(parseInt(hex.slice(3, 5), 16) / 255)
  const b = lin(parseInt(hex.slice(5, 7), 16) / 255)
  const f = (t: number): number => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116)
  const x = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.9505)
  const y = f(0.2126 * r + 0.7152 * g + 0.0722 * b)
  const z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.089)
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)]
}

/* The distance between two hues' fill inks in CIELAB (CIE76), capped: past FAR_CAP two hues read as plainly different. */
const FAR_CAP = 100
const FAR: Float32Array = (() => {
  const lab = Array.from({ length: CIV_HUES }, (_, k) => labOf(CIV_INK_HEX[fillInk(k) - INK_BASE]))
  const out = new Float32Array(CIV_HUES * CIV_HUES)
  for (let a = 0; a < CIV_HUES; a++) {
    for (let b = 0; b < CIV_HUES; b++) {
      out[a * CIV_HUES + b] = Math.min(FAR_CAP, Math.hypot(lab[a][0] - lab[b][0], lab[a][1] - lab[b][1], lab[a][2] - lab[b][2]))
    }
  }
  return out
})()

const NONE_FULL = new Uint8Array(CIV_HUES)

export function hueDistance(a: number, b: number): number {
  return FAR[a * CIV_HUES + b]
}

export class HueBook {
  private readonly hues = new Map<number, number>()
  private readonly held = new Uint16Array(CIV_HUES)
  private readonly patterns = new Map<number, number>()
  /* The hue a civ would like (-1 for none): it gets it when it takes its hue, if no civ in view or peer wears that hue and it is not its parent's. */
  wishOf: (civ: number) => number = () => -1
  overflows = 0
  changes = 0

  hueOf(civ: number): number {
    return this.hues.get(civ) ?? -1
  }

  /* The civ's texture, 0 (plain) until it holds a hue. */
  patternOf(civ: number): number {
    return this.patterns.get(civ) ?? 0
  }

  release(civ: number): void {
    const hue = this.hues.get(civ)
    if (hue !== undefined) {
      this.held[hue]--
      this.hues.delete(civ)
    }
    this.patterns.delete(civ)
  }

  /* `civs` are the civs in view, sorted by id (oldest first); civs with no hue pick biggest first (`sizeOf`), so the biggest get the hues farthest apart. A civ takes the free hue farthest from its peers' (`peersOf`, the civs of its galaxy; with none, from the hues in view); with every hue in view taken, the hue farthest from its peers', so a repeat falls between galaxies where it can. */
  assign(civs: readonly number[], parentOf: (civ: number) => number, sizeOf: (civ: number) => number = () => 0, peersOf: (civ: number) => readonly number[] = () => []): void {
    const taken = new Uint8Array(CIV_HUES)
    const pending: number[] = []
    for (const civ of civs) {
      const hue = this.hues.get(civ)
      if (hue === undefined) {
        pending.push(civ)
      } else if (taken[hue] === 0) {
        taken[hue] = 1
      } else {
        this.overflows++
      }
    }
    pending.sort((p, q) => sizeOf(q) - sizeOf(p) || p - q)
    for (const civ of pending) {
      const parentHue = this.hues.get(parentOf(civ)) ?? -1
      const peers = this.peerHues(civ, peersOf)
      const near = peers.includes(1) ? peers : taken
      const neighbours = [...peersOf(civ), ...civs]
      if (taken.includes(0)) {
        const hue = this.wished(civ, taken, peers, parentHue) ?? this.pick(taken, near, parentHue, civ)
        this.set(civ, hue, neighbours)
        taken[hue] = 1
        continue
      }
      this.overflows++
      this.set(civ, this.pick(peers, near, parentHue, civ, true, this.fullHues(neighbours, civ)), neighbours)
    }
  }

  /* Civs out of view with no hue yet (the rail lists every civ in its map hue), biggest first, take a hue none of their peers wears and farthest from the peers' hues (with no peers, from the hues in view), never their parent's while another is free, and among near ties the least held. They keep it for good, like every hue. */
  fill(civs: readonly number[], inView: ReadonlySet<number>, parentOf: (civ: number) => number, peersOf: (civ: number) => readonly number[] = () => []): void {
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
      const peers = this.peerHues(civ, peersOf)
      const avoid = peers.includes(1) ? peers : taken
      const neighbours = [...peersOf(civ), ...inView]
      const parentHue = this.hues.get(parentOf(civ)) ?? -1
      this.set(civ, this.wished(civ, taken, peers, parentHue) ?? this.pick(avoid, avoid, parentHue, civ, true, this.fullHues(neighbours, civ)), neighbours)
    }
  }

  private wished(civ: number, inView: Uint8Array, peers: Uint8Array, parentHue: number): number | null {
    const wish = this.wishOf(civ)
    return wish >= 0 && inView[wish] === 0 && peers[wish] === 0 && wish !== parentHue ? wish : null
  }

  private peerHues(civ: number, peersOf: (civ: number) => readonly number[]): Uint8Array {
    const near = new Uint8Array(CIV_HUES)
    for (const peer of peersOf(civ)) {
      const hue = this.hues.get(peer)
      if (hue !== undefined && peer !== civ) {
        near[hue] = 1
      }
    }
    return near
  }

  get size(): number {
    return this.hues.size
  }

  holders(): number[] {
    return [...this.hues.keys()]
  }

  private set(civ: number, hue: number, neighbours: readonly number[]): void {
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
    const worn = new Uint16Array(PATTERNS)
    for (const other of new Set(neighbours)) {
      if (other !== civ && this.hues.get(other) === hue) {
        worn[this.patternOf(other)]++
      }
    }
    let best = 0
    for (let p = 1; p < PATTERNS; p++) {
      if (worn[p] < worn[best]) {
        best = p
      }
    }
    this.patterns.set(civ, best)
  }

  /* The hues whose every texture a neighbour of `civ` already wears. */
  private fullHues(neighbours: readonly number[], civ: number): Uint8Array {
    const seen = new Set<number>()
    const count = new Uint8Array(CIV_HUES)
    for (const other of neighbours) {
      const hue = this.hues.get(other)
      if (other !== civ && hue !== undefined && !seen.has(other)) {
        seen.add(other)
        count[hue]++
      }
    }
    return count.map((n) => (n >= PATTERNS ? 1 : 0))
  }

  /* The free hue (not `taken`) farthest from the `near` hues; ties go to a hue no civ holds, then to HUE_ORDER. With none free: the civ's own hue, or for `always` the least-taken pick. */
  private pick(taken: Uint8Array, near: Uint8Array, parentHue: number, civ: number, always = false, full: Uint8Array = NONE_FULL): number {
    let best = -1
    let bestScore = -Infinity
    for (const hue of HUE_ORDER) {
      if (taken[hue] === 1 && !always) {
        continue
      }
      let gap = FAR_CAP
      for (let other = 0; other < CIV_HUES; other++) {
        if (near[other] === 1) {
          gap = Math.min(gap, FAR[hue * CIV_HUES + other])
        }
      }
      const own = this.hues.get(civ) === hue
      const score = gap - (full[hue] === 1 ? 2000 : 0) - (taken[hue] === 1 ? 1000 : 0) - (hue === parentHue ? 100 : 0) - (this.held[hue] > 0 && !own ? 4 * this.held[hue] : 0)
      if (score > bestScore) {
        best = hue
        bestScore = score
      }
    }
    if (best >= 0 && (always || taken[best] === 0)) {
      return best
    }
    this.overflows++
    return this.hues.get(civ) ?? HUE_ORDER[civ % CIV_HUES]
  }
}
