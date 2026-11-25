export type CardView = 'star' | 'planet' | 'moon' | 'galaxy'

export const DEFAULT_ROWS: Readonly<Record<CardView, readonly string[]>> = {
  star: ['kind', 'stage', 'life', 'remnant', 'feed', 'summary', 'notes', 'strip'],
  planet: ['cls', 'life', 'zone', 'host', 'impact', 'moonList', 'strip'],
  moon: ['mtype', 'mparent', 'strip'],
  galaxy: ['gtype', 'stars', 'habitable', 'life', 'ice', 'minds', 'band', 'history'],
}

export const MORE_ROWS: Readonly<Record<CardView, readonly string[]>> = {
  star: ['mass', 'age', 'metals', 'barren', 'spin', 'pair', 'stripHistory'],
  planet: ['lifeStep', 'lifeSpan', 'pmass', 'radius', 'orbit', 'year', 'temp', 'moons', 'stripHistory'],
  moon: ['msize', 'mperiod', 'stripHistory'],
  galaxy: ['members', 'gmass', 'dark', 'hole', 'gplanets', 'gage', 'halo', 'metalStrip', 'historyMore'],
}

export function shownRows(view: CardView, expanded: boolean): string[] {
  return expanded ? [...DEFAULT_ROWS[view], ...MORE_ROWS[view]] : [...DEFAULT_ROWS[view]]
}
