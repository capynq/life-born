import { Draws } from '../../../render/closer/draws'
import { clamp, hash, hex, mix, type RGB } from '../../base/math'
import { stuffOf, type Stuff } from '../../land/near/figure/stuff'
import type { Kind, PlanName } from './kind'
import { COATS, COOL, EYE, GLOWS, HOOF, HORNS, NOSE, PLANS, QUIRKS, SHELLS, SIZE, TONES, VARIES, WARM } from './kinds.constants'

/* The inks of one colour from its shade to where the sun lies on it. */
export function tonesOf(c: RGB): Stuff {
  return stuffOf(TONES.map(([k, cool]): RGB => {
    const toward = cool > 0 ? COOL : WARM
    const ink = (i: 0 | 1 | 2): number => clamp(Math.round(mix(c[i] * k, toward[i], Math.abs(cool))), 0, 255)
    return [ink(0), ink(1), ink(2)]
  }))
}

/* A colour turned on the wheel by so many turns. */
function turned([r, g, b]: RGB, by: number, light: number): RGB {
  const c = Math.cos(by * Math.PI * 2)
  const s = Math.sin(by * Math.PI * 2) / Math.sqrt(3)
  const k = (1 - c) / 3
  const one = (p: number, q: number, n: number): number => clamp((p * (c + k) + q * (k - s) + n * (k + s)) * light, 0, 255)
  return [one(r, g, b), one(g, b, r), one(b, r, g)]
}

const pick = <T>(of: readonly T[], at: number): T => of[Math.min(of.length - 1, Math.floor(at * of.length))]

/* The kind a seed makes: a build that could stand, drawn within its bounds, with horns, tail, coat and colours of its own. */
export function kindOf(seed: number, plan: PlanName, coat = hash(seed, 71)): Kind {
  const w = PLANS[plan]
  const d = new Draws(Math.floor(hash(seed, 11) * 4294967296))
  const grown = (of: readonly [number, number]): number => d.within(of) * SIZE
  const built = {
    legs: w.legs, splay: w.splay * SIZE, nape: w.nape * SIZE,
    leg: grown(w.leg), thin: grown(w.thin), long: grown(w.long), hind: grown(w.hind), fore: grown(w.fore), rise: grown(w.rise), hump: grown(w.hump),
    neck: grown(w.neck), lean: d.within(w.lean), head: grown(w.head), snout: grown(w.snout), ear: grown(w.ear),
  }
  const quirk = pick(QUIRKS, hash(seed, 13))
  const glow = quirk === 'glows' ? hex(pick(GLOWS, hash(seed, 47))) : null
  const turn = (hash(seed, 17) * 2 - 1) * VARIES.hue
  const light = 1 + (hash(seed, 19) * 2 - 1) * VARIES.light
  const [back, belly, mark] = pick(COATS, coat).map((c) => turned(hex(c), turn, light))
  return {
    seed, plan, built, quirk, glow,
    horn: pick(w.horns, hash(seed, 23)), tail: pick(w.tails, hash(seed, 29)), coat: pick(w.coats, hash(seed, 31)),
    mane: hash(seed, 37) < w.mane, spines: hash(seed, 41) < w.spines ? 5 + Math.floor(hash(seed, 43) * 3) : 0,
    shell: w.shell === true, wool: w.wool === true,
    stuffs: {
      coat: tonesOf(back), belly: tonesOf(belly), mark: tonesOf(glow ?? mark),
      horn: tonesOf(hex(pick(HORNS, hash(seed, 53)))), shell: tonesOf(hex(pick(SHELLS, hash(seed, 59)))), hoof: tonesOf(hex(HOOF)), nose: tonesOf(hex(NOSE)), eye: tonesOf(hex(EYE)),
    },
  }
}
