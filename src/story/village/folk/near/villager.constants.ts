import { hex } from '../../../base/math'
import { stuffOf } from '../../../land/near/figure/stuff'

/* The measures of a grown one, in cells over the soles; a child is `child` of it with a head of its own. */
export const BUILT = { hip: 4.5, hips: 0.95, shoulder: 8.3, shoulders: 1.95, head: 11, skull: 1.95, leg: 0.85, arm: 0.72, hand: 0.68, boot: 0.8, waist: 1.75, breast: 1.95, hem: 2.35 } as const
export const SMALL = { much: 0.58, skull: 1.55, head: 6.6 } as const

/* A stride's half, how high a foot comes, how far an arm swings, and how one goes up and down; how soon one turns and falls into step; the breath. */
export const GAIT = { stride: 1.9, lift: 1.2, arm: 1.5, bob: 0.4, turn: 9, eager: 12, breath: 1.5, deep: 0.09 } as const

/* One seen from the side is turned a little to the viewer. */
export const ASIDE = 0.32

/* The face, by how far it leans from straight ahead: where the hair begins, and the eyes. */
export const FACE = { hair: 0.52, side: 0.8, from: 0.12, eye: 0.36, up: 0.02, wide: 0.11, high: 0.17, blink: 0.03 } as const

export const EYE = stuffOf([hex('#1b1218'), hex('#1b1218'), hex('#241820'), hex('#2e2028'), hex('#3a2a32')])
export const CLAYS = stuffOf([hex('#7a3f24'), hex('#98522f'), hex('#b4663b'), hex('#c9794a'), hex('#dd9563')])
export const LOGS = stuffOf([hex('#432b20'), hex('#5a3c2c'), hex('#735036'), hex('#8c6242'), hex('#a47a55')])
export const STRAWS = stuffOf([hex('#93702f'), hex('#b98d3e'), hex('#d0a850'), hex('#e6c266'), hex('#f3d98c')])
export const IRON = stuffOf([hex('#55535c'), hex('#6e6b75'), hex('#8e8a94'), hex('#aba8b2'), hex('#cfccd6')])

/* Of a bright blade, that was on the anvil. */
export const BRIGHT = stuffOf([hex('#7f8c9c'), hex('#aab6c4'), hex('#cdd7e2'), hex('#eaf1f8'), hex('#ffffff')])

/* A hammer's head, the worn faces of it and of the anvil. */
export const WROUGHT = stuffOf([hex('#2f3540'), hex('#4a5261'), hex('#6d7789'), hex('#95a1b4'), hex('#c6d0de')])
export const WORN = stuffOf([hex('#5c6577'), hex('#8490a3'), hex('#aeb9c9'), hex('#d3dce7'), hex('#f4f8fc')])

/* The hammer: from its end to its head, how thick and how long that is. */
export const HAMMER = { from: -3, to: 7.8, half: 1.25, r: 1.15, d: 1.7 } as const
/* The buckets of a yoke: how far out they hang and how much one is nearer to the viewer, where their rims are and how large they are. */
export const PAILS = { out: 7, deep: 1.6, top: 4.2, r: 1.65, high: 2.9 } as const
export const BRIM = { r: 5.2, crown: 2.15, flower: 0.85 } as const
export const BASKET = { out: 4.9, up: 3.2, half: 1.15, r: 1.45 } as const

/* One knocked over: how high his back is over the ground and where his middle is, how soon he lies there. */
export const LYING = { back: 1.7, mid: 6.4, eager: 16 } as const

/* The shadow: how far a cell of height throws it, its body and its head, and how flat it lies. */
export const CAST = { x: 1.15, y: 0.7, long: 11, body: 1.5, head: 2.1, flat: 0.55, much: 0.32 } as const
/* That of one who lies there. */
export const LAID = { x: 0, y: 0, long: 0, body: 6.6, head: 6.6, flat: 0.24 } as const

/* The sheet: cells to each side, over the soles and under them. */
export const ROOM = { wide: 13, high: 20, low: 4 } as const

/* A boat: how high her side is, how far her ends rise, how broad her rim is, how grainy her wood, what lights it, and in how many ways she is drawn. */
export const DUGOUT = { high: 1.9, lift: 1.3, rim: 0.5, grain: 0.34, light: [226, 178, 126], ways: 72 } as const
/* The one in it: how far over his seat each part is and how thick, how far his hands reach out. */
export const SITTER = { hip: { up: 0.4, r: 1.7 }, neck: { up: 2.6, r: 1 }, head: { up: 5.2, r: 1.75 }, hair: { up: 0.75, back: 0.45, r: 1.3 }, arm: { out: 2.6, up: 2.6, r: 0.6 } } as const
