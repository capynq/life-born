import type { CivIcon } from '../civIcons'

/* Every word of the people's card (LB-147): what a people is in now and why and how it ended (its keys: keyText.ts). One line each, and each true to what the sim holds; no state says what the arrow beside the stars, the keys or the pattern's second phase deny (tests/people-table.test.ts). The rail takes its pictures from the same states. The setting sun stands for an end in sight: every end the sim dates is a fading; the blast is for a brink that is open. */
export type PeopleMood = 'thrive' | 'calm' | 'warn' | 'danger' | 'ended' | 'joined'

/* Both ways a people leaves the card's keys to others: gone, or living on inside another people. */
export const isOver = (mood: PeopleMood): boolean => mood === 'ended' || mood === 'joined'

export interface PeopleWords {
  title: string
  why: string
  icon: CivIcon
  mood: PeopleMood
}

/* Said in amber when they have just come through it, and the line of a calm people that has it behind them. */
export const ENDURED_WHY = 'They came through one brink; the next ends them'

export const PEOPLE_STATE = {
  rising: { title: 'Minds are rising', why: 'They learn to speak, to hunt and to make fire', icon: 'rising', mood: 'calm' },
  farms: { title: 'Farms and villages', why: 'They live off the land and spread over it', icon: 'farms', mood: 'calm' },
  cities: { title: 'Cities cover their world', why: 'A great fall would put them back on their farms', icon: 'cities', mood: 'calm' },
  space: { title: 'Reaching for space', why: 'They look for a way to other stars', icon: 'space', mood: 'calm' },
  stars: { title: 'Steady', why: 'They hold their stars together', icon: 'stars', mood: 'calm' },
  home: { title: 'Stayed home', why: 'They chose their own world over the stars', icon: 'home', mood: 'calm' },
  homeBoom: { title: 'Growing fast', why: 'More people and bigger towns every age', icon: 'boom', mood: 'thrive' },
  boom: { title: 'Growing fast', why: 'They settle star after star', icon: 'boom', mood: 'thrive' },
  losing: { title: 'Losing stars', why: 'They hold fewer now than a moment ago', icon: 'falling', mood: 'calm' },
  trade: { title: 'Growing rich', why: 'Trade with their neighbours fills their stores', icon: 'trade', mood: 'thrive' },
  golden: { title: 'A golden age', why: 'Rich, and of one mind', icon: 'golden', mood: 'thrive' },
  still: { title: 'Standing still', why: 'Little changes from age to age', icon: 'stagnation', mood: 'calm' },
  overreach: { title: 'Stretched thin', why: 'More stars than they can hold together', icon: 'apart', mood: 'warn' },
  pullback: { title: 'Pulling back', why: 'They give up stars to hold the rest', icon: 'pullback', mood: 'warn' },
  bust: { title: 'The boom has broken', why: 'They grew too fast, and towns stand empty', icon: 'bust', mood: 'warn' },
  shortage: { title: 'Shortages spread', why: 'The trade boom used up what they had', icon: 'shortage', mood: 'warn' },
  breakaway: { title: 'Losing their own', why: 'Some of their stars became a new people', icon: 'uprising', mood: 'warn' },
  war: { title: 'At war', why: 'They fight another people for their stars', icon: 'war', mood: 'warn' },
  homeWar: { title: 'At war', why: 'Their countries fight each other', icon: 'war', mood: 'warn' },
  civilWar: { title: 'War among themselves', why: 'Their own stars fight each other', icon: 'war', mood: 'warn' },
  famine: { title: 'Hungry', why: 'There is not enough food for all', icon: 'famine', mood: 'warn' },
  plague: { title: 'Sick', why: 'A plague spreads from town to town', icon: 'plague', mood: 'warn' },
  uprising: { title: 'Uprising', why: 'They rise against their rulers', icon: 'uprising', mood: 'warn' },
  dark: { title: 'A dark age', why: 'Poor, and fewer with every age', icon: 'dark', mood: 'warn' },
  recover: { title: 'They recover', why: 'The dark age is behind them', icon: 'recover', mood: 'calm' },
  last: { title: 'On their last chance', why: ENDURED_WHY, icon: 'dusk', mood: 'warn' },
  dusk: { title: 'In their twilight', why: 'The last of their ages draws to its end', icon: 'dusk', mood: 'warn' },
  near: { title: 'Close to their end', why: 'It can come any moment now', icon: 'dusk', mood: 'danger' },
  sun: { title: 'Losing their world', why: 'Their sun soon ends all life there', icon: 'crisis', mood: 'warn' },
} as const satisfies Record<string, PeopleWords>

export type PeopleStateId = keyof typeof PEOPLE_STATE

/* "They are gone within 30 million years". */
export function nearWhy(years: string): string {
  return `They are gone within ${years}`
}

/* "They fight the Umazu for their stars". */
export function warWhy(name: string): string {
  return `They fight the ${name} for their stars`
}

/* "Stars they hold: 5, 2 lost just now". */
export function starsLabel(stars: number, delta: number): string {
  return `Stars they hold: ${stars}${delta === 0 ? '' : `, ${Math.abs(delta)} ${delta > 0 ? 'won' : 'lost'} just now`}`
}

export const PEOPLE_TEXT = {
  region: 'A civilisation',
  ended: 'A civilisation that has ended',
  asks: 'A civilisation asks you',
  keys: 'What you can do',
  others: 'Others who ask you',
  frame: 'Frame them again',
  stars: 'Stars they hold now; the arrow is the last stars won or lost',
  back: 'Look back: the moments of their life, their ages and their wars',
  more: 'More: how rich and united they are, their stars, their neighbours',
  watch: 'Watch them: the view and the clock follow them',
  unwatch: 'Watching them (W to stop)',
  close: 'Close (Esc)',
  body: 'The card of',
  bodyTip: 'Its own facts, with the keys to follow and save it',
} as const

const COUNT_WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'] as const

export function heirsText(heirs: number): string {
  return heirs === 0 ? 'no one lives on' : `${COUNT_WORDS[heirs] ?? String(heirs)} ${heirs === 1 ? 'people lives' : 'peoples live'} on`
}

export const APART_TITLE = 'They broke apart'
export const ASCENDED_TITLE = 'They ascended'

/* A union is no death: "They joined the Umazu", "After 3.2 billion years · they live on as one people". */
export function joinedTitle(name: string): string {
  return `They joined the ${name}`
}

export function joinedWhy(lived: string, living: boolean): string {
  return `After ${lived} · ${living ? 'they live on as one people' : 'and that people is gone now too'}`
}

/* "By their own choice, after 3.2 billion years". */
export function ascendedWhy(lived: string): string {
  return `By their own choice, after ${lived}`
}

/* "After 3.2 billion years · two peoples live on": its whole life, and what came of it. */
export function endWhy(lived: string, heirs: number): string {
  return `After ${lived} · ${heirsText(heirs)}`
}
