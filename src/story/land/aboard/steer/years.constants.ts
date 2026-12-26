/* The words of the years, from the largest down, and what a single one is called. */
export const UNITS = [
  { from: 1e9, of: 1e9, word: 'billion years' },
  { from: 1e6, of: 1e6, word: 'million years' },
  { from: 0, of: 1, word: 'years' },
] as const
export const ONE = 'year'
