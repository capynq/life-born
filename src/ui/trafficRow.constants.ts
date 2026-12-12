/* The Traffic row's glyphs (LB-133 step 6): SPRITE_ART x SPRITE_ART art pixels each, '#' lit and '+' dim. The craft that fly inside the system (hops, shuttles, builders) take the warm white head and sand tail they are drawn in (CRAFT_INKS); a launch's ship and probe and a dark age keep the pale grey of a ship. */

export const GLYPH_INKS: Readonly<Record<'craft' | 'ship', { lit: string; dim: string }>> = {
  craft: { lit: '#ffecdc', dim: '#c9a35e' },
  ship: { lit: '#cfd6e6', dim: '#76819e' },
}

export type TrafficGlyph = 'hop' | 'shuttle' | 'builder' | 'ship' | 'probe' | 'dark'

export const CRAFT_GLYPHS: ReadonlySet<TrafficGlyph> = new Set(['hop', 'shuttle', 'builder'])

export const TRAFFIC_GLYPHS: Readonly<Record<TrafficGlyph, readonly string[]>> = {
  hop: ['.........', '...+++...', '..+...+..', '.+.....#.', '.+.......', '##.....##', '##.....##', '.........', '.........'],
  shuttle: ['....#....', '....+....', '.........', '...###...', '..#####..', '..#####..', '...###...', '.........', '.........'],
  builder: ['......++.', '.......+.', '........+', '#.+.#.+.+', '........+', '.......+.', '......++.', '.........', '.........'],
  ship: ['.........', '...#.....', '....##...', '++++###..', '....##...', '...#.....', '.........', '.........', '.........'],
  probe: ['.........', '.........', '....#....', '++.###...', '....#....', '.........', '.........', '.........', '.........'],
  dark: ['.........', '...+++...', '..+...+..', '.+.....+.', '.+.....+.', '.+.....+.', '..+...+..', '...+++...', '.........'],
}
