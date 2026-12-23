import { formatCount } from './describe'

/* The words of the civilisations rail (LB-135): its head, its rows' labels, its plate and its news. */

export const RAIL_LABEL = 'Civilisations'
export const COLOURS_TIP = 'Colour the map by civilisation (V)'
export const FOLD_TIP = 'Hide the list'
export const UNFOLD_TIP = 'Show every civilisation'
export const NO_ROOM_TIP = 'No room for the list here now'
export const WATCH_TIP = 'Watch them: follow them at their pace (W)'
export const WATCH_STOP_TIP = 'Stop watching (W)'
export const NEWS_TIP = 'Go there'

export const civLine = (count: number): string => `${RAIL_LABEL} ${formatCount(count)}`

/* The tally's hover (design 5, HUD): starfaring, lights settled and ended. */
export function civTipText(starfaring: number, lights: number, ended: number): string {
  return `${formatCount(starfaring)} starfaring · ${formatCount(lights)} ${lights === 1 ? 'light' : 'lights'} settled · ${formatCount(ended)} ended`
}

export const troubleText = (count: number): string => (count === 0 ? '' : `${formatCount(count)} in trouble · `)
export const countTip = (tally: string, trouble: number): string => `${tally}\n${troubleText(trouble)}click or J for the next one`

export const askTip = (question: string): string => `A question waits: ${question}`
export const askLabel = (question: string): string => `a question waits: ${question}`
export const starsLabel = (stars: number): string => `${formatCount(stars)} ${stars === 1 ? 'star' : 'stars'}`
export const heldTip = (stars: number): string => `They hold ${starsLabel(stars)}`
export const peakTip = (peak: number): string => `At their height they held ${starsLabel(peak)}`
export const rowLabel = (facts: readonly string[]): string => `${facts.filter((f) => f !== '').join(', ')}: fly there`
export const watchLabel = (name: string, watching: boolean): string => (watching ? `Stop watching ${name} (W)` : `Watch ${name}: follow them at their pace (W)`)

export const countriesText = (n: number): string => `${n} ${n === 1 ? 'country' : 'countries'}`
export const citiesText = (n: number): string => `${n} ${n === 1 ? 'city' : 'cities'}`
export const homeWorldTip = (era: string, countries: number, cities: number): string => `Home world: ${era}, ${countriesText(countries)}, ${citiesText(cities)}`
