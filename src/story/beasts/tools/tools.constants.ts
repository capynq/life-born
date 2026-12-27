import { BEASTLY } from '../../hands/things/strewn'

/* A push throws it `fast` cells a second, the less the heavier it is by `weighs`, and it slides to a stand; for its last `rises` seconds it gets up. */
export const BLOWN = { fast: 128, weighs: 0.4, slows: 2.4, hops: 40, rises: 0.9, young: 0.4, least: 3 } as const

/* How soon a blow makes it forget who fed it, how used a herd is at once to one who gives it water, and how long one shakes itself. */
export const FELT = { forgets: 1, cools: 0.45, shakes: 1.5, heals: 0.6, minded: 280 } as const

/* Food: from how far a herd smells it, how near he may stand while one goes to it, how much less with each time it was fed, how long it eats. `offers`: so near it comes to one who stands with food in his arms, `knows`: one that knows him. */
export const FOOD = { every: 0.3, smells: 135, shy: 31, less: 0.34, bold: 0.65, keen: 1.3, eats: 4.2, beside: 0.7, known: 30, draws: 100, offers: 27, knows: 15, slow: 6, hurry: 1.7, lights: 9 } as const

/* The fruit that grows by a herd: how many, how far from its home, how far from everything else, and in how many years what was taken has grown again. */
export const GOURDS = { many: 4, near: 24, far: 74, clear: 17, tries: 14, ripens: 1e5 } as const

/* The numbers under which a world remembers its beasts: for the herds of each spot so many, for each herd so many, for each beast so many. The iron one dug out is iron like any other. */
export const KEPT = { dead: BEASTLY, fed: BEASTLY * 2, gourd: BEASTLY * 3, dug: BEASTLY * 4, iron: 1e11, spot: 2000, herd: 1000, each: 10, most: 4 } as const

/* One that knows him comes to him now and then, stands a while and goes again; one of a kind that follows stays by him. */
export const TAME = { sees: 150, every: [16, 34], stays: [4, 8], beside: 15, heels: 21, room: 9, run: 60 } as const

/* A rope on one: how fast it runs against it, how long its breath lasts, by how heavy it is, how much sooner it is gone if he leans against it, and how long it stands when it is over; it is won again only once its breath is back to `rested`. */
export const ROPE = { runs: 0.94, breath: 2.6, heavy: 0.9, leans: 1.7, spent: 0.03, rested: 0.9, stands: 7, r: 9, up: 0.72, worth: 0.5, dust: 0.09 } as const
