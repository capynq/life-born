/* The marks of a station and a colony on a world's picture in the card's row (LB-143), in the icon tones, and their words. */

export const WORK_GLYPHS = {
  wings: ['....w....', 'bib.h.bib', 'ubuhyhubu', 'bub.S.bub', '....S....'],
  wheel: ['...hwh...', '.hh.w.hS.', 'h...h...S', 'wwwhyhhhS', 'h...S...d', '.hS.S.Sd.', '...Sdd...'],
  colony: ['....i..w.', '...icc.w.', '.icccbih.', 'iccybciyi', 'hhhhhhhhh'],
  wreck: ['.........', '.dS.h.d..', 'S....S..d', 'SSd.n.S..', 'S...S...d', '.d.....d.', '...Sd....'],
  ruin: ['.......z.', '...z...x.', '.z..x.xz.', 'z....xx.x', 'zzxzzxzxx'],
} as const

/* What each tone fades to when the lights are out. */
export const DARK_INKS: Readonly<Record<string, string>> = { w: 'S', h: 'S', S: 'd', y: 'k', i: 'S', c: 'd', b: 'd', u: 'n' }

/* The names of a station's ages, by STATION. */
export const STATION_NAMES: readonly string[] = ['Small station', 'Docking station', 'Wheel station', 'Space port', 'Station city']

export const WORKS_TEXT = {
  station: (stage: number, people: string): string => `${STATION_NAMES[stage] ?? STATION_NAMES[0]} of ${people}`,
  broken: (people: string): string => `Broken station · ${people} are gone`,
  colony: (people: string): string => (people === '' ? 'Colony' : `Colony of ${people}`),
  ruin: 'Ruins of a colony',
  dark: (what: string): string => `${what} · dark`,
} as const
