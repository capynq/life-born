import type { RGB } from '../../base/math'
import type { Stuff } from '../../land/near/figure/stuff'

export type PlanName = 'stag' | 'ox' | 'shell' | 'strider' | 'boar' | 'wool' | 'neck' | 'crawler' | 'cat' | 'hound'
export type HornName = 'none' | 'prongs' | 'branch' | 'wide' | 'curl' | 'nose' | 'crest' | 'tusks' | 'feelers' | 'sail'
export type TailName = 'none' | 'tuft' | 'thick' | 'long' | 'fan' | 'stub'
export type CoatName = 'plain' | 'bands' | 'spots' | 'saddle' | 'socks' | 'patches'

/* The one small thing about a kind that no one is told. */
export type Quirk = 'glows' | 'digs' | 'follows' | 'keen' | 'bold'

/* What a kind of beast is made of. */
export interface Stuffs {
  readonly coat: Stuff
  readonly belly: Stuff
  readonly mark: Stuff
  readonly horn: Stuff
  readonly shell: Stuff
  readonly hoof: Stuff
  readonly nose: Stuff
  readonly eye: Stuff
}

/* The measures of a grown one, in cells: `leg` from the ground to its hips, `rise` how much higher its shoulders are, the trunk by its half length and its thickness behind and before, `lean` how steep its neck stands. */
export interface Built {
  readonly legs: 2 | 4 | 6
  readonly leg: number
  readonly thin: number
  readonly splay: number
  readonly long: number
  readonly hind: number
  readonly fore: number
  readonly rise: number
  readonly hump: number
  readonly neck: number
  readonly nape: number
  readonly lean: number
  readonly head: number
  readonly snout: number
  readonly ear: number
}

/* One kind of beast, the same each time for the seed it is made from. */
export interface Kind {
  readonly seed: number
  readonly plan: PlanName
  readonly built: Built
  readonly horn: HornName
  readonly tail: TailName
  readonly coat: CoatName
  readonly mane: boolean
  readonly spines: number
  readonly shell: boolean
  readonly wool: boolean
  readonly stuffs: Stuffs
  readonly quirk: Quirk
  /* The light in its marks, if there is one. */
  readonly glow: RGB | null
}

/* How high its back is where one would sit on it. */
export const backOf = ({ built: { leg, rise, hind, fore }, shell }: Kind): number => leg + rise * 0.5 + (hind + fore) * 0.5 + (shell ? 2.4 : 0)

/* How heavy a grown one is, 1 is he. */
export const massOf = ({ built: { hind, fore, long } }: Kind): number => ((hind + fore) / 2) ** 2 * long * 0.036
