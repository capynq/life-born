/* A universe made beforehand is shown at its star so many seconds after the burst: the years have run up by then, and she is awake within 6 s. */
export const MADE_AT_S = 2.6

/* Under the page's base address. */
export const SHELF = { folder: 'universes', index: 'index.json' } as const

/* No packed universe unpacks to more than this. */
export const UNPACKED_CAP = 32 * 1024 * 1024

export const PLAYED_KEY = 'lifeborn.story.played'
export const MADE_DB = { name: 'lifeborn.made', store: 'next', key: 'next', version: 1 } as const

/* How long one slice of making runs, the year it gives a seed up, and how many times a slice's own length it then lies still: at most a quarter of one core. */
export const BREW = { sliceMs: 8, lastYear: 4e9, rests: 3 } as const
/* How long a new Story waits for a ready universe, in ms: from when it was looked for, and less once she has pressed. */
export const SEEK_MS = { most: 3000, pressed: 1000 } as const
