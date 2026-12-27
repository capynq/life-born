/* The one table of Story's keys. Every reader takes its codes from here, and a test holds the caps the hints show to it. */
export const KEYS = {
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  ahead: ['KeyW', 'ArrowUp'],
  astern: ['KeyS', 'ArrowDown'],
  hand: ['KeyE'],
  tool: ['KeyF'],
  choose: ['Digit1', 'Digit2', 'Digit3', 'Digit4'],
  look: ['KeyQ'],
  hop: ['Space'],
  shift: ['ShiftLeft', 'ShiftRight'],
  map: ['KeyM'],
  back: ['Escape'],
  ship: ['KeyI'],
  keys: ['KeyH'],
  farther: ['Minus'],
  nearer: ['Equal'],
} as const

/* What moves him or her, and leaves no place. */
export const STEERING: readonly string[] = [...KEYS.left, ...KEYS.right, ...KEYS.ahead, ...KEYS.astern]

/* All that can call off what a deed set going. */
export const MOVES: readonly string[] = [...STEERING, ...KEYS.shift, ...KEYS.hop]

/* So long is Shift held before he leaves where he is, in seconds. */
export const LEAVE_S = 0.6

/* So long the leave ring glows after a refused key, in seconds. */
export const PULSE_S = 0.8

/* The keys that do deeds: held over into another place, they count only from their next press. */
export const DEED_KEYS: readonly string[] = [...KEYS.hand, ...KEYS.tool, ...KEYS.hop, ...KEYS.shift]
/* The places that are one for a held key, by the name the hints know them by; one that is not named here changes nothing. */
export const PLACE_OF: Readonly<Partial<Record<string, string>>> = {
  waits: 'sky', drift: 'sky', cold: 'sky', fly: 'sky', over: 'sky', by: 'sky', whole: 'sky',
  down: 'air', low: 'air', aboard: 'aboard', asleep: 'aboard', foot: 'ground', sprung: 'ground', rides: 'ground',
  held: 'held', hull: 'hull', mast: 'hull', drawn: 'hull', map: 'map', stars: 'map',
}
