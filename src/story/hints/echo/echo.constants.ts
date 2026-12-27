import type { RGB } from '../../base/math'
import type { Place } from '../cue'
import type { Key } from '../hints.constants'

/* What a pressed key or button is called on the drawn ones. */
export const DRAWN: Readonly<Record<string, Key>> = {
  KeyW: 'w', KeyA: 'a', KeyS: 's', KeyD: 'd', ArrowUp: 'w', ArrowLeft: 'a', ArrowDown: 's', ArrowRight: 'd',
  KeyE: 'e', KeyF: 'f', KeyQ: 'q', KeyI: 'i', KeyM: 'm', KeyH: 'h', Minus: 'minus', Equal: 'equal', Space: 'space', ShiftLeft: 'shift', ShiftRight: 'shift', Left: 'left', Right: 'right',
}

/* These say that they do nothing where they do nothing. */
export const DOERS: ReadonlySet<Key> = new Set<Key>(['e', 'f', 'q', 'i', 'm', 'space', 'shift'])

/* Those that do something in a place although its line does not tell of them; where all is silent every one does. */
const ALL: readonly Key[] = [...DOERS]
export const ALSO: Partial<Record<Place, readonly Key[]>> = {
  none: ALL, waits: ALL, asleep: ALL, drift: ['w' as const, 'shift', 'space'], cold: ['shift', 'space'],
  down: ['m'], low: ['m', 'i'], foot: ['m'], sprung: ['m'], rides: ['m'], aboard: ['m', 'i'], whole: ['space', 'shift', 'i'], held: ['i', 'q'], map: ['space'],
}

/* The long lines begin short: which of their keys wait, and after which of these acts they come if they were not used or shown before. */
export const GROWS: ReadonlySet<Place> = new Set<Place>(['fly', 'over', 'by', 'foot', 'sprung'])
const LOW = ['air/low', 'fuel/low', 'hull/low'] as const
export const JOINS: Partial<Record<Key, readonly string[]>> = {
  shift: ['go', 'land'], q: ['scan', ...LOW], i: LOW, zoom: ['whole', 'walk'], m: ['whole'], e: ['take', 'scoop', 'land', 'dock'], f: ['weld', 'melt', 'fling', 'douse', 'line', 'crack', 'lead', 'shock'], space: ['key/shift', 'spring'],
}
/* So many keys stand in the line at once. One that serves by what is before him stays so many seconds longer; one pressed so often he knows well, and it gives way to the others. */
export const FEW = { most: 3, stays: 4, well: 8 } as const
/* These keys stand in the line only where there is something for them: always in these places, else while one of the acts of the key is offered. */
export const SERVES: Partial<Record<Key, readonly Place[]>> = {
  e: ['over', 'by', 'held', 'aboard', 'asleep', 'rides'], f: ['low', 'hull', 'mast'], q: ['map', 'stars'], m: ['whole', 'map', 'stars', 'gaze', 'held'], zoom: ['waits', 'whole', 'held', 'foot', 'sprung', 'rides', 'low', 'aboard', 'hull', 'drawn'],
}
/* So long one that joins is lit. */
export const JOINED_S = 1.2

/* Seconds a pressed key stays lit in the line, a drawn hold stays, a key shakes and a click's ring opens; how fast a drawn one comes and goes; and that an act done so often is not explained any more; `no`: how long the sign of what cannot be done stands where he clicked for it; for calm eyes a ring stands this far open. */
export const ECHO = { lit: 0.35, hold: 1.7, nay: 0.7, ring: 0.4, no: 1.4, still: 0.3, fades: 14, knows: 6 } as const
/* How a key shakes: so many times, so many cells to each side; and how far under the line of keys. */
export const NAY = { turns: 3, by: 2, under: 9 } as const
/* The line through what is refused, and for calm eyes through a key: how far it reaches over it, and its colour. */
export const STRIKE = { over: 1, ink: [255, 128, 104] as RGB } as const
/* The sign over a place where she cannot come down: its radius and how `high` over the click, in cells; the ground under her, so far down and `half` so wide; how fast it comes, how strong the ship is, and how far the shade goes round it. */
export const REFUSED = { r: 10, high: 19, line: 5, half: 5, comes: 9, ship: 0.9, back: 3 } as const
