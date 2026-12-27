import type { CoatName, HornName, PlanName, Quirk, TailName } from './kind'

type Span = readonly [number, number]

export interface Plan {
  readonly legs: 2 | 4 | 6
  readonly leg: Span
  readonly thin: Span
  readonly splay: number
  readonly long: Span
  readonly hind: Span
  readonly fore: Span
  readonly rise: Span
  readonly hump: Span
  readonly neck: Span
  readonly nape: number
  readonly lean: Span
  readonly head: Span
  readonly snout: Span
  readonly ear: Span
  readonly horns: readonly HornName[]
  readonly tails: readonly TailName[]
  readonly coats: readonly CoatName[]
  readonly mane: number
  readonly spines: number
  readonly shell?: boolean
  readonly wool?: boolean
}

/* The builds a kind may have, each a beast that could stand and walk; the seed draws within them. */
export const PLANS: Readonly<Record<PlanName, Plan>> = {
  stag: { legs: 4, leg: [6.4, 8], thin: [0.62, 0.74], splay: 0, long: [3.6, 4.4], hind: [2.1, 2.4], fore: [2.3, 2.7], rise: [0.1, 0.7], hump: [0, 0.4], neck: [4.4, 5.8], nape: 1.15, lean: [0.85, 1.1], head: [1.4, 1.6], snout: [1.7, 2.2], ear: [1.5, 2.1], horns: ['branch', 'prongs', 'curl', 'crest'], tails: ['stub', 'tuft'], coats: ['spots', 'saddle', 'bands', 'socks'], mane: 0.3, spines: 0 },
  ox: { legs: 4, leg: [4.4, 5.4], thin: [1, 1.25], splay: 0, long: [4.6, 5.4], hind: [2.8, 3.2], fore: [3.6, 4.2], rise: [0.6, 1.4], hump: [0.8, 1.7], neck: [2.8, 3.4], nape: 2.1, lean: [0.05, 0.3], head: [2, 2.3], snout: [1.8, 2.2], ear: [1.3, 1.7], horns: ['wide', 'curl', 'nose', 'sail'], tails: ['tuft', 'long'], coats: ['patches', 'saddle', 'plain', 'bands'], mane: 0.75, spines: 0 },
  shell: { legs: 4, leg: [3.6, 4.4], thin: [1.2, 1.45], splay: 0.7, long: [3.5, 4], hind: [2.5, 2.9], fore: [2.5, 2.9], rise: [0, 0.2], hump: [0, 0], neck: [4, 5.4], nape: 1.15, lean: [0.5, 0.8], head: [1.6, 1.9], snout: [1.1, 1.5], ear: [0, 0], horns: ['none', 'crest', 'nose'], tails: ['stub'], coats: ['spots', 'bands', 'plain'], mane: 0, spines: 0, shell: true },
  strider: { legs: 2, leg: [7.4, 9.2], thin: [0.62, 0.75], splay: 0, long: [2, 2.5], hind: [2.2, 2.6], fore: [2.9, 3.4], rise: [0.6, 1.2], hump: [0, 0], neck: [5.4, 7], nape: 0.85, lean: [1.1, 1.3], head: [1.35, 1.6], snout: [1.9, 2.6], ear: [0, 0], horns: ['crest', 'none', 'feelers'], tails: ['fan'], coats: ['plain', 'spots', 'saddle', 'bands'], mane: 0.3, spines: 0 },
  boar: { legs: 4, leg: [2.7, 3.3], thin: [0.75, 0.95], splay: 0, long: [3.2, 3.9], hind: [2.2, 2.6], fore: [2.8, 3.2], rise: [0.2, 0.6], hump: [0.2, 0.7], neck: [1.9, 2.3], nape: 1.7, lean: [-0.1, 0.1], head: [1.7, 2], snout: [2, 2.7], ear: [1.1, 1.6], horns: ['tusks', 'nose'], tails: ['stub', 'tuft'], coats: ['bands', 'saddle', 'patches', 'spots'], mane: 0.2, spines: 0.8 },
  wool: { legs: 4, leg: [3.6, 4.6], thin: [0.62, 0.8], splay: 0, long: [2.2, 2.9], hind: [3.1, 3.6], fore: [3.1, 3.6], rise: [0, 0.3], hump: [0, 0], neck: [2.8, 3.6], nape: 1.2, lean: [0.35, 0.8], head: [1.5, 1.8], snout: [1.1, 1.6], ear: [1.7, 2.6], horns: ['curl', 'none', 'prongs'], tails: ['none', 'stub'], coats: ['plain', 'patches'], mane: 0, spines: 0, wool: true },
  neck: { legs: 4, leg: [5.4, 6.8], thin: [1, 1.25], splay: 0, long: [3.8, 4.6], hind: [2.9, 3.3], fore: [2.8, 3.3], rise: [0.2, 1], hump: [0, 0.3], neck: [8, 10], nape: 1.45, lean: [0.95, 1.15], head: [1.4, 1.65], snout: [1.4, 1.9], ear: [0.8, 1.3], horns: ['prongs', 'crest', 'none'], tails: ['thick', 'long'], coats: ['patches', 'spots', 'bands', 'socks'], mane: 0.4, spines: 0.4 },
  crawler: { legs: 6, leg: [3.4, 4.2], thin: [0.62, 0.8], splay: 3.4, long: [4.2, 5], hind: [2.4, 2.8], fore: [2.2, 2.6], rise: [0, 0.3], hump: [0, 0.5], neck: [2, 2.6], nape: 1.5, lean: [0.1, 0.35], head: [1.6, 1.9], snout: [0.7, 1.1], ear: [0, 0], horns: ['feelers', 'nose', 'sail'], tails: ['stub', 'long'], coats: ['bands', 'spots', 'saddle'], mane: 0, spines: 0.6 },
  cat: { legs: 4, leg: [4.4, 5.2], thin: [0.8, 0.95], splay: 0, long: [4.2, 5], hind: [1.7, 1.95], fore: [2.1, 2.4], rise: [0.2, 0.5], hump: [0.2, 0.5], neck: [2.3, 2.8], nape: 1.3, lean: [0.25, 0.4], head: [1.7, 1.9], snout: [0.9, 1.2], ear: [1.1, 1.5], horns: ['none', 'tusks'], tails: ['long'], coats: ['bands', 'spots', 'saddle'], mane: 0.15, spines: 0.1 },
  hound: { legs: 4, leg: [4.6, 5.6], thin: [0.7, 0.85], splay: 0, long: [3.6, 4.4], hind: [1.6, 1.9], fore: [2.3, 2.7], rise: [0.5, 1.1], hump: [0.3, 0.8], neck: [2.4, 3], nape: 1.35, lean: [0.3, 0.55], head: [1.5, 1.7], snout: [1.9, 2.5], ear: [1.6, 2.2], horns: ['none', 'crest', 'tusks'], tails: ['thick', 'tuft'], coats: ['saddle', 'socks', 'plain'], mane: 0.7, spines: 0.3 },
}

/* Who grazes. */
export const GRAZERS: readonly PlanName[] = ['stag', 'ox', 'shell', 'strider', 'boar', 'wool', 'neck', 'crawler']

/* Coats that stand out from grass, sand and snow alike: the back, the belly, the marks. */
export const COATS = [
  ['#a8603a', '#ecd0a4', '#5c2d24'],
  ['#637a9c', '#cdd8e0', '#35405e'],
  ['#dccaa2', '#f7f0da', '#94603e'],
  ['#7a5442', '#c9a582', '#3c2829'],
  ['#d29a48', '#f6e3ae', '#77432a'],
  ['#8b587c', '#dfc0cb', '#4a2a4e'],
  ['#46858a', '#c4e2d0', '#1e4655'],
  ['#a5a4aa', '#ebe9e2', '#4d4a58'],
  ['#4a4a60', '#a29db0', '#d9a550'],
  ['#c67f74', '#f5dac6', '#77394a'],
] as const

/* What a shell is of: never of the colour of what it covers. */
export const SHELLS = ['#b98a42', '#6d7a3e', '#5e6474', '#a45a3c', '#cdb98a', '#51433f'] as const

/* How much larger all of them are than the measures above. */
export const SIZE = 1.18

/* How far a coat's hue may be turned from these, in turns, and how much lighter or darker it may be. */
export const VARIES = { hue: 0.035, light: 0.09 } as const

export const HORNS = ['#e8dcc0', '#c9b493', '#6c5a55', '#3f3a44', '#d9a066'] as const
export const HOOF = '#3b2f35'
export const NOSE = '#33262c'
export const EYE = '#17101a'

/* What he ties round the neck of one that knows him. */
export const CLOTH = '#e8702c'

/* A light a kind has in its marks, seen when it is dark. */
export const GLOWS = ['#7ff0d8', '#ffd277', '#b79cff', '#8fe0ff'] as const

export const QUIRKS: readonly Quirk[] = ['glows', 'digs', 'follows', 'keen', 'bold']

/* The inks of a stuff from one colour: how light each step is, and how much of the evening's blue or the sun's yellow is in it. */
export const TONES = [[0.52, 0.34], [0.74, 0.16], [1, 0], [1.16, -0.08], [1.32, -0.2]] as const
export const COOL = [58, 48, 104] as const
export const WARM = [255, 240, 205] as const
