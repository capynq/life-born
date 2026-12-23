/* A list of exceptions may only shrink. Its ceiling is the number of entries it holds: adding one takes a reason and a higher ceiling in the same change, dropping one takes a lower ceiling. */

export function ceilingProblems(list: string, entries: Record<string, string>, ceiling: number): string[] {
  const keys = Object.keys(entries)
  const out = keys.filter((key) => entries[key].trim() === '').map((key) => `${key}: ${list} gives no reason for it`)
  if (keys.length > ceiling) out.push(`${list}: ${keys.length} entries over a ceiling of ${ceiling}: an added one needs a reason and the ceiling raised on purpose`)
  if (keys.length < ceiling) out.push(`${list}: ${keys.length} entries under a ceiling of ${ceiling}: lower the ceiling to ${keys.length}`)
  return out
}
