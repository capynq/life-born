/* The area line's tip: the counts of the whole stage, or only those seen since the universe was opened. */
export function areaTip(low: number, top: number, whole: boolean): string {
  const count = low === top ? String(top) : `${low} to ${top}`
  return whole ? `Their stars this stage: ${count}` : `Their stars since you opened this universe: ${count}`
}
