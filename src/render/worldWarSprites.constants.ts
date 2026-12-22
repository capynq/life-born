/* The battle mark on a home world's globe: two crossed swords on a red disc with a dark rim, in four sizes, and a small plain cross for the Natural view. `o` the rim, `r` the disc, `w` a blade, `h` a hilt, `.` nothing. */
export const BATTLE_BIG = [
  '.....ooooooo.....',
  '...oorrrrrrroo...',
  '..orrrrrrrrrrro..',
  '.orwwrrrrrrrwwro.',
  '.orwwwrrrrrwwwro.',
  'orrrwwwrrrwwwrrro',
  'orrrrwwwrwwwrrrro',
  'orrrrrwwwwwrrrrro',
  'orrrrrrwwwrrrrrro',
  'orrrhrwwwwwrhrrro',
  'orrrhhwwrwwhhrrro',
  'orrrrhhrrrhhrrrro',
  '.orrhhhhrhhhhrro.',
  '.orhhrrrrrrrhhro.',
  '..orrrrrrrrrrro..',
  '...oorrrrrrroo...',
  '.....ooooooo.....',
] as const

export const BATTLE_MID = [
  '....ooooo....',
  '..oorrrrroo..',
  '.owwrrrrrwwo.',
  '.owwwrrrwwwo.',
  'orrwwwrwwwrro',
  'orrrwwwwwrrro',
  'orrrrwwwrrrro',
  'orhrwwwwwrhro',
  'orhhwwrwwhhro',
  '.orhhrrrhhro.',
  '.ohhrhrhrhho.',
  '..oorrrrroo..',
  '....ooooo....',
] as const

export const BATTLE_SMALL = [
  '..ooooo..',
  '.owrrrwo.',
  'orwwrwwro',
  'orrwwwrro',
  'orrrwrrro',
  'orrwwwrro',
  'ohhwrwhho',
  '.ohrrrho.',
  '..ooooo..',
] as const

export const BATTLE_TINY = [
  '.ooooo.',
  'owrrrwo',
  'orwrwro',
  'orrwrro',
  'orwrwro',
  'owrrrwo',
  '.ooooo.',
] as const

/* The ring that blinks round a town just taken. */
export const TOWN_RING = ['xxxxx', 'x...x', 'x...x', 'x...x', 'xxxxx'] as const

export const BATTLE_QUIET = ['w.w', '.w.', 'w.w'] as const
