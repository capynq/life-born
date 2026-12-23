/* The life line's live war mark (LB-133): its key on the world lane and its words. */
export const LIVE_WAR_KEY = 'war:live'

export const LIVE_WAR_COPY = {
  tip: (a: string, b: string, more: number): string => `${a} against ${b}: being fought now${more > 0 ? ` (and ${more} more ${more === 1 ? 'war' : 'wars'})` : ''} · click to turn their world to it`,
} as const

/* A click on the mark turns the globe only if the close-up shows it within this many ticks. */
export const FACE_ASK_TICKS = 30

/* The room the pictures of the home world's row take, in CSS pixels at UI scale 1: between two of them, half of one, and from now to the middle of the live war's mark. */
export const LANE_ROOM = { gap: 22, edge: 10, war: 22 } as const
