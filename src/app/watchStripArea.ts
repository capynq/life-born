import type { StarSample } from './civTimeline'

/* The watch strip's star count (LB-124 watch): stars won and lost are not pictograms but a running count with a tick for the last change, and a thin area line of the count inside the stage the civ is in, on the same axis as that stage's pictograms. In a stage placed by year a sample sits at its year; in an open-ended stage (among the stars), whose pictograms sit in order rather than by year, a sample sits between the pictograms that came before and after it, so a turning point lands where the count was when it came. */

/* The lowest count shown sits this high, so the line spans the band between the lowest and highest counts and a few stars won or lost still show. */
const FLOOR = 0.15

export interface StripArea {
  /* x (0 to 1 along the track) and y (FLOOR at the lowest count shown, 1 at the highest; 0.5 when flat) of each point, oldest first. */
  xs: number[]
  ys: number[]
  /* The lowest and highest counts shown, for its tip. */
  low: number
  top: number
  /* Where the counts the page heard begin: the line left of it only stands for them (after a load the earlier ones are not known). */
  heard: number
}

export interface StripCount {
  stars: number
  /* The last change: positive for stars won, negative for stars lost, 0 for none heard; `at` names the sample, so a new change can tick again. */
  delta: number
  at: number
}

export interface AreaAxis {
  /* The stage's span on the track and its years; `now` is where the now line sits. */
  left: number
  right: number
  from: number
  to: number
  now: number
  /* For an open-ended stage: its pictograms' places by their order (seq), oldest first; null to place samples by year. */
  anchors: { seq: number; left: number }[] | null
}

export function countOf(samples: readonly StarSample[]): StripCount | null {
  const last = samples[samples.length - 1]
  if (last === undefined) {
    return null
  }
  const before = samples[samples.length - 2]
  return { stars: last.stars, delta: before === undefined ? 0 : last.stars - before.stars, at: last.seq }
}

/* Linear in order (seq) between the anchors around it; `ends` brackets the samples by the stage's start and the now line. */
function byOrder(seq: number, ends: readonly { seq: number; left: number }[]): number {
  for (let k = 1; k < ends.length; k++) {
    const a = ends[k - 1]
    const b = ends[k]
    if (seq <= b.seq) {
      return b.seq > a.seq ? a.left + ((b.left - a.left) * (seq - a.seq)) / (b.seq - a.seq) : b.left
    }
  }
  return ends[ends.length - 1].left
}

/* A first sample this far into the stage's years or less was taken at its start. */
const AT_START = 0.02

/* The area of the counts held in `stage`, from its start to now: the count it came in with (the last sample before it) or, when that was never heard, the first one known, held back to the start. Null while nothing is known, and while they hold one star and always did: a flat line at one says nothing. */
export function areaOf(samples: readonly StarSample[], stage: number, axis: AreaAxis): StripArea | null {
  const shown = samples.filter((s) => s.stage === stage)
  const carried = shown.length === 0 ? samples[samples.length - 1] : samples[samples.indexOf(shown[0]) - 1]
  const known = carried === undefined ? shown : [carried, ...shown]
  const top = Math.max(1, ...known.map((s) => s.stars))
  const low = Math.min(...known.map((s) => s.stars))
  if (known.length === 0 || top <= 1) {
    return null
  }
  const height = (stars: number): number => (top === low ? 0.5 : FLOOR + ((1 - FLOOR) * (stars - low)) / (top - low))
  const xs: number[] = []
  const ys: number[] = []
  const anchors = axis.anchors
  const first = known[0].seq
  const last = known[known.length - 1].seq
  const ends = anchors === null ? [] : [{ seq: Math.min(first, anchors[0]?.seq ?? first) - 1, left: axis.left }, ...anchors, { seq: Math.max(last, anchors[anchors.length - 1]?.seq ?? last) + 1, left: axis.now }]
  const spanYears = axis.to - axis.from
  for (const s of shown) {
    const x = anchors !== null ? byOrder(s.seq, ends) : Number.isFinite(spanYears) && spanYears > 0 ? axis.left + ((s.year - axis.from) / spanYears) * (axis.right - axis.left) : axis.now
    xs.push(Math.min(axis.now, Math.max(axis.left, x)))
    ys.push(height(s.stars))
  }
  for (let k = 1; k < xs.length; k++) {
    xs[k] = Math.max(xs[k], xs[k - 1])
  }
  const atStart = carried !== undefined || (shown[0].year - axis.from) / spanYears <= AT_START
  const heard = atStart ? axis.left : xs[0]
  xs.unshift(axis.left)
  ys.unshift(height(known[0].stars))
  xs.push(axis.now)
  ys.push(ys[ys.length - 1])
  return { xs, ys, low, top, heard }
}
