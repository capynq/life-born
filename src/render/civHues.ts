import { CIV_HUES, CIV_INK_HEX, fillInk, HUE_ORDER, INK_BASE } from './civInk'

/* Which hue each people wears on the map, the rail, the banners and its globe (LB-9 C4, LB-124, LB-145), and which texture (PATTERNS). A people keeps both for life and nothing of them is saved: they are dealt in id order, each from facts that never change (its parent, the year it was born, the galaxy it was born in, its nod's wish) and from the looks already dealt to the older peoples alive at its birth, so a live page, a reload and a second tab deal the same. It takes the hue fewest older mates of its birth galaxy wear, then the one farthest (by FAR, a distance between the fill inks as the eye sees them) from theirs, never its parent's while another is as good, then the one fewest older peoples anywhere wear; its texture is the one fewest mates of that hue wear, then the one fewest older peoples anywhere wear, so that two who become mates when galaxies merge differ. */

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

export function hueDistance(a: number, b: number): number {
  return FAR[a * CIV_HUES + b]
}

/* What a people's look is dealt from. `ended` is the year it ended, absent while it lives; `birthGalaxy` is below 0 for none. */
export interface People {
  parent: number
  born: number
  birthGalaxy: number
  ended?: number
}

export class HueBook {
  private readonly hues: number[] = []
  private readonly patterns: number[] = []
  private next = 0
  /* The hue a people would like (-1 for none): it gets it when it is dealt, if no mate wears it and it is not its parent's. */
  wishOf: (civ: number) => number = () => -1

  /* One past the highest id dealt. */
  get size(): number {
    return this.next
  }

  hueOf(civ: number): number {
    return this.hues[civ] ?? -1
  }

  /* The people's texture, 0 (plain) until it holds a hue. */
  patternOf(civ: number): number {
    return this.patterns[civ] ?? 0
  }

  /* Deals the peoples from the last one dealt up to id `top`, in id order. */
  deal(top: number, of: (civ: number) => People | undefined): void {
    for (; this.next <= top; this.next++) {
      const one = of(this.next)
      if (one !== undefined) {
        this.dealOne(this.next, one, of)
      }
    }
  }

  private dealOne(civ: number, one: People, of: (civ: number) => People | undefined): void {
    const alive = new Uint16Array(CIV_HUES)
    const mates = new Uint16Array(CIV_HUES)
    const worn = new Uint16Array(CIV_HUES * PATTERNS)
    const wornAnywhere = new Uint16Array(CIV_HUES * PATTERNS)
    for (let older = 0; older < civ; older++) {
      const other = of(older)
      if (other === undefined || (other.ended !== undefined && other.ended < one.born)) {
        continue
      }
      const hue = this.hues[older]
      alive[hue]++
      wornAnywhere[hue * PATTERNS + this.patterns[older]]++
      if (one.birthGalaxy >= 0 && other.birthGalaxy === one.birthGalaxy) {
        mates[hue]++
        worn[hue * PATTERNS + this.patterns[older]]++
      }
    }
    const parentHue = this.hueOf(one.parent)
    const wish = this.wishOf(civ)
    const hue = wish >= 0 && mates[wish] === 0 && wish !== parentHue ? wish : pickHue(mates, alive, parentHue)
    this.hues[civ] = hue
    this.patterns[civ] = pickPattern(hue, worn, wornAnywhere)
  }
}

/* Ties go to the plainest. */
function pickPattern(hue: number, worn: Uint16Array, wornAnywhere: Uint16Array): number {
  let best = 0
  for (let p = 1; p < PATTERNS; p++) {
    const at = hue * PATTERNS + p
    const held = hue * PATTERNS + best
    if (worn[at] < worn[held] || (worn[at] === worn[held] && wornAnywhere[at] < wornAnywhere[held])) {
      best = p
    }
  }
  return best
}

/* Ties go to HUE_ORDER. */
function pickHue(mates: Uint16Array, alive: Uint16Array, parentHue: number): number {
  let best = HUE_ORDER[0]
  let bestScore = -Infinity
  for (const hue of HUE_ORDER) {
    let gap = FAR_CAP
    for (let other = 0; other < CIV_HUES; other++) {
      if (mates[other] > 0) {
        gap = Math.min(gap, FAR[hue * CIV_HUES + other])
      }
    }
    const score = gap - 1000 * mates[hue] - (hue === parentHue ? 100 : 0) - 4 * alive[hue]
    if (score > bestScore) {
      best = hue
      bestScore = score
    }
  }
  return best
}
