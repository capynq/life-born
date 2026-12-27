import type { Key, Sign } from '../hints.constants'

export interface Row {
  key: Key
  /* What it does where the place itself has no word for it. */
  word: string
  /* What does it too, where the mouse is on. */
  mouse?: Key
  sign?: Sign
}

/* All keys there are, in two columns. */
export const ALL: readonly (readonly Row[])[] = [
  [{ key: 'wasd', word: 'move', sign: 'ship' }, { key: 'e', word: 'hand', sign: 'up' }, { key: 'f', word: 'tool' }, { key: 'choose', word: 'tools', sign: 'wave' }, { key: 'space', word: 'leap', sign: 'arc' }, { key: 'shift', word: 'leave', sign: 'up' }],
  [{ key: 'q', word: 'look', sign: 'eye' }, { key: 'zoom', word: 'near', mouse: 'wheel', sign: 'rounds' }, { key: 'm', word: 'stars', sign: 'stars' }, { key: 'i', word: 'ship', sign: 'flask' }, { key: 'esc', word: 'back' }, { key: 'h', word: 'keys' }],
]
/* What a word looks like, where a key does something else than it mostly does. */
export const WORDS: Partial<Record<string, Sign>> = { sleep: 'moon', land: 'down', drift: 'ship', burn: 'flame', up: 'up', out: 'down', dock: 'ship', fire: 'flame', walk: 'man', climb: 'man' }
/* These do the same everywhere. */
export const ALWAYS: ReadonlySet<Key> = new Set<Key>(['h', 'esc'])

/* The sheet: how wide a column and how high a row is, where its first row stands, the place of keys, signs and words in a column, the rim about it all, how dark it is behind, how strong the line about it, how strong a key is that does something here and one that does not, and how fast it comes. */
export const PAGE = { column: 138, row: 25, top: 48, sign: 42, word: 62, rim: 13, back: 0.86, line: 0.32, on: 1, off: 0.55, eager: 12, steps: 20 } as const
/* The small key that opens it: so far from the right and the top, how far about it a click counts, and how strong it is by itself. */
export const OPENER = { right: 33, top: 12, half: 8, rest: 0.4, eager: 14 } as const
