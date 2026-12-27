import { hex } from '../../base/math'

/* The cable: how long it is quiet, how long it glows before it spits and how long it spits, in seconds. `wide`: half of what it reaches to each side of itself. */
export const CABLE = { quiet: 2.7, warns: 1, spits: 0.95, wide: 8, over: 12, under: 7, beats: 9 } as const
/* What it does to one it strikes: how fast he is thrown off, what that costs of his air, and how long his lamp is dim; so long it takes to go down and to come up, and so much longer for calm eyes. */
export const STING = { vx: 46, vy: 16, air: 0.02, dimS: 1.8, low: 0.35, falls: 0.3, eases: 0.7, calm: 2.5, again: 1.4 } as const

/* The weight of a room whose drive starves: how long it is away, how long the drive hums before it comes, and how long it stays. */
export const DRIVE = { none: 6.5, warns: 2.2, full: 3.4 } as const
/* Who comes down faster than that when the weight takes him loses a breath of air. */
export const FALLS = { hard: 52, air: 0.015 } as const

/* Where there is no air his own runs so much faster; a breath is seen every so many seconds and goes toward the crack. */
export const LEAK = { breath: 6, puffS: 1.7, lasts: 2.6, pace: 15 } as const

/* His torch: how near he has to be, how near the hint for it, how long a cable and a crack take in seconds of flame, how much sooner with a key that leads it, and how many sparks fly. */
export const FLAME = { reach: 26, near: 70, cable: 3.3, air: 2.8, eager: 2, sparks: 34 } as const
/* How near a socket has to be to his hands, and how near a hint for it. */
export const SOCKET = { reach: 28, near: 80, asks: 1.2 } as const

/* A cell shines of itself, steadily: how far, how strong, how far where all of it is small, and its core. */
export const CELLS = { r: 15, a: 0.6, far: 4, core: hex('#d8ffee') } as const
/* From an empty box that he stands by a trail of points leads to the nearest cell: how far apart they are, how fast they go, how bright, after how many cells it is only a hint, how soon it comes and goes, and how far off the hull it turns. */
export const TRAIL = { each: 8, pace: 18, a: 0.8, far: 170, eases: 1.6, off: 10 } as const

/* A door that is stuck: how long it is dragged, how much sooner it is up with W, how long it takes to sink back and how long with a cell in it. */
export const DOOR = { drags: 2.4, eager: 1.6, sinks: 5, slides: 1.3, grip: 8, steps: 16, leans: 0.6 } as const

/* A room comes back: when each lamp begins after the one before it, how long it takes, in how many steps, and how it shines. The lock opens so long after the last. */
export const LIVES = { nextS: 0.9, comesS: 1.5, steps: 8, r: 92, z: 15, a: 1.25, glow: 15, c: hex('#ffcf94'), lockS: 1.1, lockSlides: 1.2, fullS: 1.6, meltsS: 3.2, melts: 6, pad: { x: 6, y: 5 } } as const

/* What a prize throws on the wall round its safe. */
export const SAFE_LIGHT = { r: 66, z: 13, a: 0.95 } as const

/* Frost about a crack: how far it goes, and how thick. */
export const FROST = { r: 74, thick: 0.85, c: hex('#cfe4f4') } as const
/* What shines of itself in the dark: a cell and the box that wants one, a drive that starves, the sky behind a crack, and a cable. */
export const GLOWS = { cell: hex('#8df0c8'), hungry: hex('#e08a3c'), sky: hex('#8fb6ff'), cable: hex('#ffcf8a'), arc: hex('#d9ecff'), slow: 1.6 } as const
/* What the light of a spitting cable falls on and how often a second its bow has another form. */
export const LIGHTS = { r: 52, z: 12, a: 0.75, c: hex('#bfd6ff'), beats: 5 } as const
/* What flies and falls for a moment: never more than so many, how a spark falls and how dust sinks. */
export const MOTES = { most: 160, falls: 62, sinks: 4, dust: hex('#cdbfa6'), breath: hex('#cfe0f4') } as const
