import type { Census } from './replay'

/* The C2 round 4 gate, per run, in the GATE_MIN game-minutes from its own first starfarer. Pattern band: star pattern changes and splits per 10 s. Quiet floor: the share of 30 s windows holding a place change (a settle, abandon, split or probe mark). Reported only: the longest stretch with no place change, probe marks per 10 s window (p50, p95) and marks as a share of place changes. A run with no starfarer scores 0. */
export const GATE_MIN = 18
export const QUIET_FLOOR = 0.75

function within(c: Census, xs: readonly number[]): number[] {
  if (c.firstStarfarer < 0) {
    return []
  }
  const end = c.firstStarfarer + GATE_MIN
  return xs.filter((m) => m >= c.firstStarfarer && m < end).map((m) => m - c.firstStarfarer)
}

function rank(xs: number[], q: number): number {
  const s = [...xs].sort((a, b) => a - b)
  return s[Math.min(s.length - 1, Math.floor(q * (s.length - 1) + 0.5))]
}

export function patternBand(c: Census): number {
  return within(c, c.changeAt).length / (GATE_MIN * 6)
}

export function quietFloor(c: Census): number {
  return new Set(within(c, c.placeAt).map((m) => Math.floor(m * 2))).size / (GATE_MIN * 2)
}

/* In game-seconds, the window edges counting as change. */
export function longestQuiet(c: Census): number {
  if (c.firstStarfarer < 0) {
    return GATE_MIN * 60
  }
  const times = [0, ...within(c, c.placeAt).sort((a, b) => a - b), GATE_MIN]
  let longest = 0
  for (let i = 1; i < times.length; i++) {
    longest = Math.max(longest, times[i] - times[i - 1])
  }
  return longest * 60
}

export function markWindows(c: Census): [number, number] {
  const counts = new Array<number>(GATE_MIN * 6).fill(0)
  for (const m of within(c, c.markAt)) {
    counts[Math.floor(m * 6)]++
  }
  return [rank(counts, 0.5), rank(counts, 0.95)]
}

export function markShare(c: Census): number {
  const place = within(c, c.placeAt).length
  return place === 0 ? 0 : within(c, c.markAt).length / place
}
