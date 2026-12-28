import { ORDER, type More, type Round } from './rounds.constants'

/* What is known of a world, or of a star with all its worlds: it is there, it is not, or nobody looked yet. */
export type Told = Readonly<Record<Round, boolean | null>> & { readonly more: More | null }

export const OPEN: Told = { water: null, leaf: null, house: null, more: null }

/* For a painter that keeps what it painted. */
export const keyOf = (t: Told): string => `${ORDER.map((k) => (t[k] === null ? '?' : t[k] ? '1' : '0')).join('')}${t.more ?? ''}`
