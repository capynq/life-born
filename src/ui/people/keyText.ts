/* What the keys of the people's card say (LB-147): two or three words, and what a press does. */
export interface KeyWords {
  label: string
  does: string
  tip?: string
}

export const KEY_TEXT = {
  trade: { label: 'See their trade', does: 'fly to the busiest lane' },
  lost: { label: 'See what they lose', does: 'fly to the last star lost' },
  home: { label: 'See their home', does: 'fly to their world' },
  ruins: { label: 'See their ruins', does: 'fly to what still stands' },
  began: { label: 'See where they began', does: 'fly to their first star' },
  noStar: { label: 'See where they began', does: 'nothing is left of their star' },
  war: { label: 'See the war', does: 'fly to where they fight' },
  back: { label: 'Look back', does: 'the moments of their life' },
  next: { label: 'Next people', does: 'the biggest other people' },
  seat: { label: 'See their home', does: 'fly to where they live now' },
  noNext: { label: 'The whole view', does: 'no other people lives now' },
  ask: { label: 'Let them ask me', does: 'the big choices come to you', tip: 'They stop and ask you at each turning point · press again and they choose for themselves' },
  askOn: { label: 'Let them ask me', does: 'on · press to stop' },
  alone: { label: 'Let them decide', does: 'the clock runs on' },
  askSoon: { label: 'Let them ask me', does: 'you choose how it goes on', tip: 'They stop and ask you at each turning point · press again and they choose for themselves' },
  slow: { label: 'Slow down', does: '' },
  run: { label: 'Run on', does: '' },
  still: { label: 'Run on', does: 'the clock stands still' },
  theirs: { label: 'Slow down', does: 'at their pace' },
  slowed: { label: 'Slowed for you', does: 'press to run on' },
} as const satisfies Record<string, KeyWords>

export function heirWords(name: string): KeyWords {
  return { label: `Watch the ${name}`, does: 'their largest heir' }
}

export function joinedWords(name: string): KeyWords {
  return { label: `Watch the ${name}`, does: 'they live on among them' }
}
