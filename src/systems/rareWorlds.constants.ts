/* The worlds their star or their youth has changed (LB-144). Times are game seconds, 360 to a billion years; light is in Earths' worth. */

/* A star's hard light: full while it is young, then falling off with its age down to a rest. The rest is lightened, so that an old universe has such worlds too. */
export const HARD_LIGHT = { youngS: 36, fade: 1.2, rest: 0.05 } as const

/* How fast a world with a deep air loses it, by the hard light it takes in, its size and how weakly it holds on: from where a tail is seen, and where it is full. */
export const AIR_LOSS: readonly [number, number] = [250, 1200]

/* A lava world crumbles where it is hot enough for rock to boil (K) and too light to hold on to it (Earths). KIC 12557548 b, the first one known, is at some 2000 K and lighter than Mercury. */
export const CRUMBLE = { hotK: [1500, 2000], massEarth: [0.12, 0.3] } as const

/* A light sub-Neptune still swollen with the warmth it was born with: up to this mass, not strongly heated, and only while young. Not every one is so: the share that is, and how many times its settled radius its air reaches. */
export const PUFF = { massEarth: [4, 5.5], coolK: [800, 1000], ageS: [90, 150], share: 1 / 6, salt: 0x70756666, swell: 2.9 } as const

/* A hot giant under strong light for long enough loses all its gas, the lighter the sooner: light by age by lightness, against 300 Earths for a billion years at a million Earths' light over the clock's scale. */
export const BARE_CORE = { boiled: [0.9, 1.3], unit: 1e6, perEarths: 300 } as const
/* What is left weighs 40 Earths for a giant of 350, and more for a heavier one; TOI-849 b: 39 Earths, 3.4 Earth radii. */
export const CORE_SIZE = { massEarth: 40, ofEarths: 350, massPower: 0.35, radiusEarth: 3.4, radiusPower: 0.27 } as const
