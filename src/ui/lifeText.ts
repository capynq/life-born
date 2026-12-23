/* The words of watching a people on the card (LB-124 watch, LB-135). */
export const LIFE_TEXT = {
  region: 'Watching a civilisation',
  track: 'What happened to them',
  frame: 'Frame them again',
  stars: 'Stars they hold now; the arrow is the last stars won or lost',
  watching: 'Watching',
  stop: 'Stop watching (W)',
  sides: 'What the card shows',
  life: 'What happened to them',
  holdings: 'What they hold now',
} as const

export function bodySideTip(name: string): string {
  return name === '' ? 'The card of what is selected' : `The card of ${name}`
}
