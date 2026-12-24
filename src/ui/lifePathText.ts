/* The tips of the life path's pictures (LB-135). */
export const LIFE_PATH_LABEL = 'Its life so far, and what comes next'

export const LIFE_PATH_TIP = {
  cloud: 'A cloud of gas',
  star: 'A star that shines',
  brown: 'A brown dwarf: never hot enough to be a star, it only cools',
  giant: 'A red giant: old and swollen',
  dwarf: 'A white dwarf: the core left behind',
  neutron: 'A neutron star: a crushed core',
  hole: 'A black hole',
  galaxy: 'The heart of its galaxy',
} as const

export function fallTips(target: string): { comet: string; shield: string; world: string } {
  return { comet: 'A comet on its way', shield: 'A shield will turn it away', world: `Falls on ${target}` }
}

export function castOutTips(origin: string, cause: string): { star: string; world: string; rogue: string } {
  return { star: `Its star: ${origin}`, world: `A world of ${origin}`, rogue: `Adrift between the stars: ${cause}` }
}
