/* The low card's own words (LB-135): the tips and labels of its keys and of the row of pictures. */
export const RENAME_TIP = 'Click to rename'
export const ABSORBED_NAME_TIP = 'This star is gone, so its name stays as it was'
export const RELEASE_TIP = 'Unsave · this body leaves Saved · its earlier Story rows stay'
export const PORTRAIT_TIP = 'Frame this world (Enter)'
export const SAVE_TIP = 'Save (B)'
export const UNSAVE_TIP = 'Unsave (B)'

export const CARD_TEXT = {
  follow: 'Follow (F)',
  following: 'Following (F stops)',
  cloudsOn: 'Clouds · on',
  cloudsOff: 'Clouds · off',
  more: 'More about it',
  less: 'Less',
  ended: 'The universe has ended',
  system: 'Its star and worlds',
  star: 'To its star',
  suns: 'Its two stars',
  moons: 'Its moons',
  portraitOfPeople: 'To the people here',
  neighbours: 'Peoples they have met',
  watch: 'Watch them',
  watching: 'Watching',
  watchTip: 'Watch them: follow them at their pace (W)',
  watchingTip: 'Stop watching (W)',
  sparkTip: 'Stars they held over time; the white dot is now',
  sparkLabel: 'Stars held over time',
  release: 'Unsave',
  galaxySpark: 'Stars in this galaxy over its life, the newest on the right',
  galaxyPortrait: 'Galaxy portrait',
  stages: 'Stages',
  left: 'Left',
  held: 'For',
  apart: 'Apart',
  turn: 'Orbit',
  history: 'History',
} as const

export function shieldTip(name: string): string {
  return `${name}: the people here`
}

export function starTip(name: string): string {
  return name === '' ? CARD_TEXT.star : `To the star ${name}`
}

export function pairTip(name: string): string {
  return `To both stars of ${name}`
}

/* The mass of star A or B on the pair's card. */
export function starMass(letter: string): { label: string; tip: string } {
  return { label: `Star ${letter}`, tip: `Mass of star ${letter}` }
}

export function neighbourTip(word: string, name: string): string {
  return `${word}: ${name}. Click to go there`
}

/* What a fact means, where its line alone does not say it. */
export const FACT_TIP = {
  year: 'Orbits on screen are sped up · this is the real year',
  orbit: "How far it orbits from its star, as a multiple of the Earth's distance from the Sun (1 AU)",
  halo: 'Stars, dead stars and black holes that belong to this galaxy but sit outside its drawn edge. Hover or select it to see them tinted.',
  mass: 'The mass of its stars, dead stars and black holes together, in Suns: each light stands for about 100 million stars',
} as const

export function holeCapTip(percent: number): string {
  return `Stops growing by feeding at ${percent}% of its stars' mass. Black holes that merge in can push it past that.`
}

export function meterTip(tip: string, lo: string, hi: string): string {
  return `${tip}. The bar runs from ${lo} to ${hi}`
}

export function followTip(name: string): string {
  return `Follow ${name}`
}
