import type { RGB } from '../../base/math'
import type { Place } from '../cue'
import type { Key } from '../hints.constants'

/* What a pressed key or button is called on the drawn ones. */
export const DRAWN: Readonly<Record<string, Key>> = {
  KeyW: 'w', KeyA: 'a', KeyS: 's', KeyD: 'd', ArrowUp: 'w', ArrowLeft: 'a', ArrowDown: 's', ArrowRight: 'd',
  KeyE: 'e', KeyQ: 'q', KeyI: 'i', KeyM: 'm', Space: 'space', ShiftLeft: 'shift', ShiftRight: 'shift', Left: 'left', Right: 'right',
}

/* These say that they do nothing where they do nothing. */
export const DOERS: ReadonlySet<Key> = new Set<Key>(['e', 'q', 'i', 'm', 'space', 'shift'])

/* Those that do something in a place although its line does not tell of them; where all is silent every one does. */
const ALL: readonly Key[] = [...DOERS]
export const ALSO: Partial<Record<Place, readonly Key[]>> = {
  none: ALL, waits: ALL, asleep: ALL, drift: ['w' as const, 'shift', 'space'], cold: ['shift', 'space'],
  down: ['m'], low: ['m', 'i'], foot: ['m'], sprung: ['m'], aboard: ['shift', 'm', 'i'], whole: ['space', 'shift', 'i'], held: ['e', 'shift', 'i', 'q'], map: ['space'],
}

/* Seconds a pressed key stays lit in the line, a drawn hold stays, a key shakes and a click's ring opens; how fast a drawn one comes and goes; and that an act done so often is not explained any more; for calm eyes a ring stands this far open. */
export const ECHO = { lit: 0.35, hold: 1.7, nay: 0.7, ring: 0.4, still: 0.3, fades: 14, knows: 6 } as const
/* How a key shakes: so many times, so many cells to each side; and how far under the line of keys. */
export const NAY = { turns: 3, by: 2, under: 9 } as const
/* The line through a key that is refused, for calm eyes: how far it reaches over the cap, and its colour. */
export const STRIKE = { over: 1, ink: [255, 128, 104] as RGB } as const
