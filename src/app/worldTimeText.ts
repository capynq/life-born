/* Years after their minds, short: 2,130 yr, 21 kyr, 2.1 Myr. */
export function sinceText(years: number): string {
  const y = Math.max(0, years)
  if (y < 10_000) {
    return `${Math.round(y).toLocaleString('en-US')} yr`
  }
  if (y < 1e6) {
    return `${Number((y / 1e3).toPrecision(y < 1e5 ? 2 : 3))} kyr`
  }
  return y < 1e9 ? `${Number((y / 1e6).toPrecision(2))} Myr` : `${Number((y / 1e9).toPrecision(2))} Gyr`
}

/* A look's years: from and to, or from and how long when both round to the same words. */
export function bandText(from: number, to: number): string {
  if (to <= from) {
    return sinceText(from)
  }
  const a = sinceText(from)
  const b = sinceText(to)
  return a === b ? `${a} +${sinceText(to - from)}` : `${a} – ${b}`
}
