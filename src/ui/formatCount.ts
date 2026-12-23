/* A whole number with its thousands grouped: the game's one rule for a large number. */
export function formatCount(value: number): string {
  return String(Math.round(value)).replace(/\B(?=(\d{3})+(?!\d))/g, ',')
}
