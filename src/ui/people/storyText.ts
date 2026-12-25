/* The look-back of a people (LB-147). */
export const STORY_TEXT = {
  title: 'Look back',
  region: 'The moments of their life',
  ages: 'Their ages',
  moments: 'Their moments',
  earlier: 'Who lived on their world before them',
  none: 'Nothing heard of them yet',
  now: 'now',
  undated: 'earlier',
  close: 'Close (Esc)',
  notYet: 'not yet',
  since: (ago: string): string => `since ${ago}`,
  look: 'click to see their world then',
  fly: 'click to fly there',
  alike: (count: number): string => `${count} like this, the last`,
} as const

export const AGE_TITLE: Readonly<Record<string, string>> = { rising: 'Minds are rising', farms: 'Farms and villages', cities: 'Cities cover their world', space: 'Reaching for space', stars: 'Among the stars', home: 'Stayed home' }

export function agoText(years: string): string {
  return `${years} ago`
}
