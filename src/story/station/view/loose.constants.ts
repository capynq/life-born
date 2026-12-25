/* What floats in the rooms, where it is at first and how large it is to a hand. */
export const ADRIFT = [
  { is: 'pot', x: 146, y: -20, r: 8 }, { is: 'mug', x: 72, y: 24, r: 5 }, { is: 'water', x: 92, y: -8, r: 5 }, { is: 'jar', x: 60, y: -14, r: 5 },
  { is: 'tube', x: 222, y: -34, r: 7 }, { is: 'tube', x: 166, y: 36, r: 7 }, { is: 'page', x: 131, y: 2, r: 5 }, { is: 'page', x: 224, y: 14, r: 5 },
  { is: 'jar', x: -44, y: 18, r: 5 }, { is: 'clock', x: 28, y: 32, r: 9 },
] as const

/* How it goes: its own slow drift, how a body near by sets it moving, and how that dies down again. Speeds in cells a second. */
export const DRIFT = { own: 1.6, touch: 9, shove: 0.55, least: 7, most: 46, dies: 0.35, back: 0.5, spin: 0.09 } as const

/* A picture of each, and so many of it on the way round. */
export const SPRITE = { size: 44, turns: 24 } as const

/* The clock of a ship like hers, stopped: the long hand's rounds. */
export const STOPPED = 7.62
