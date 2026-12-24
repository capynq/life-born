/* The words of the worlds their star or their youth has changed (LB-144). */

export const WORN_TEXT = {
  air: { subNeptune: 'Evaporating sub-Neptune', giant: 'Evaporating hot Jupiter', story: 'Its star blows its air away', young: 'A young star shines hard, and this world is near it', near: 'It is so close to its star that it can not hold its air' },
  dust: { name: 'Crumbling lava world', story: 'So hot that its rock boils off as dust' },
  puff: { name: 'Super-puff', story: 'Too young to have shrunk' },
  core: { name: 'Bare core of a giant', story: 'Its star boiled off its gas', going: 'Its star boils off its gas' },
} as const

/* What the rare list calls them. */
export const RARE_WORN = {
  air: 'Evaporating world',
  dust: WORN_TEXT.dust.name,
  puff: WORN_TEXT.puff.name,
  core: WORN_TEXT.core.name,
} as const

/* A star is young, for the story of a world that loses its air, up to this age in game seconds (half a billion years). */
export const YOUNG_STAR_S = 180

export function puffNote(settled: string): string {
  return `Once it has cooled it will shrink to ${settled} times the size of the Earth`
}

export function coreNote(giant: string): string {
  return `It was a giant of ${giant} times the mass of the Earth`
}
