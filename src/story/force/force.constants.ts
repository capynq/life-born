/* `windup`: seconds a press is held before it strikes the living, and `slack`: cells a thing may move out of reach and still be worked on. `most`: blows sent out that are taken up in one step, and `queued` waiting at all. `hops`: how often one is passed on, keeping `fades` of its strength each time. `moment`: a sent blow counts as this many seconds of its force, at once. */
export const BLOWS = { windup: 0.6, slack: 6, most: 8, queued: 64, hops: 3, fades: 0.7, moment: 1 } as const

/* A person who was struck: seconds on the ground after a push, what a second of heat of strength 1 does (1 is the worst), and the seconds that takes to heal. */
export const HURT = { down: 3, burn: 0.5, heals: 40 } as const
