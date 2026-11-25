import { GATE_MIN, longestQuiet, markShare, markWindows, patternBand, QUIET_FLOOR, quietFloor } from './gate'
import type { Census } from './replay'

export { GATE_MIN } from './gate'

/* The C2 targets (docs/design/2026-11-25-civilisations.md, 2.9), judged on the pooled median over seeds and salts. First starfarers follow first minds, which the life tuning sets, so that row is reported, not judged. The rhythm target "a visible change every 10 to 30 s" is a rate of 1/3 to 1 star pattern change or split per 10 s. */
export const TARGETS = {
  firstContact: [40, 55],
  united: [45, 60],
  firstLost: [45, 65],
  alive60: [8, 14],
  alive90: [25, 45],
  changesPer10s: [1 / 3, 1],
} as const


/* Changes per 10 s by civs of 2+ lights in the GATE_MIN minutes after the run's first starfarer. */
export function anchoredRate(c: Census): number {
  if (c.firstStarfarer < 0) {
    return 0
  }
  const end = c.firstStarfarer + GATE_MIN
  return c.wideAt.filter((m) => m >= c.firstStarfarer && m < end).length / (GATE_MIN * 6)
}

export function quantile(xs: readonly number[], q: number): number {
  if (xs.length === 0) {
    return Number.NaN
  }
  const sorted = [...xs].sort((a, b) => a - b)
  const at = (sorted.length - 1) * q
  const lo = Math.floor(at)
  const hi = Math.ceil(at)
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (at - lo)
}

const END_NAMES = ['', 'self', 'cosmic', 'other', 'faded', 'worldLost', 'universe']
const BRINK_NAMES = ['dusk', 'collapse', 'few', 'home']
const TP_NAMES = ['filter', 'leap', 'contact', 'crisis', 'shortage', 'brink']
const never = (x: number): number => (x < 0 ? Infinity : x)
const f = (x: number, d = 1): string => (Number.isFinite(x) ? x.toFixed(d) : 'never')

export interface Summary {
  label: string
  runs: number
  firstMinds: number[]
  firstStarfarer: number[]
  firstContact: number[]
  united: number[]
  firstLost: number[]
  alive: Record<number, number[]>
  starfaring: Record<number, number[]>
  inward: Record<number, number[]>
  settled: Record<number, number[]>
  bornMinds: Record<number, number[]>
  breakaways: Record<number, number[]>
  ended: Record<number, number[]>
  tps: Record<number, number>
  endedUnder3: number
  causes: Record<number, number>
  brinks: Record<number, number>
  firstLostWhy: Record<string, number>
  tpOpened: Record<number, number>
  changes: number[]
  wide: number[]
  /* The 2+ light change rate per 10 s in the GATE_MIN minutes from the run's own first starfarer (0 when it has none). */
  anchored: number[]
  band: number[]
  floor: number[]
  quiet: number[]
  markP50: number[]
  markP95: number[]
  markShare: number[]
  probeContacts: number[]
  firstProbeContact: number[]
  firstContactOfProbeRuns: number[]
  marks: number[]
  markDelay: number[]
  strandedDelay: number[]
  withWide: number[]
  patterns: number[]
  splits: number[]
  settles: number[]
  withChange: number[]
}

export function summarise(label: string, runs: readonly Census[]): Summary {
  const per = (pick: (c: Census) => Record<number, number>): Record<number, number[]> => {
    const out: Record<number, number[]> = {}
    for (const c of runs) {
      for (const [k, v] of Object.entries(pick(c))) {
        ;(out[Number(k)] ??= []).push(v)
      }
    }
    return out
  }
  const tps: Record<number, number> = {}
  for (const c of runs) {
    for (const n of c.endedTps) {
      tps[n] = (tps[n] ?? 0) + 1
    }
  }
  const fold = (pick: (c: Census) => Record<number, number>): Record<number, number> => {
    const out: Record<number, number> = {}
    for (const c of runs) {
      for (const [k, v] of Object.entries(pick(c))) {
        out[Number(k)] = (out[Number(k)] ?? 0) + v
      }
    }
    return out
  }
  const rate = (c: Census, x: number): number => (c.rhythm.windows > 0 ? x / c.rhythm.windows : 0)
  return {
    label,
    runs: runs.length,
    firstMinds: runs.map((c) => never(c.firstMinds)),
    firstStarfarer: runs.map((c) => never(c.firstStarfarer)),
    firstContact: runs.map((c) => never(c.firstContact)),
    united: runs.map((c) => never(c.united)),
    firstLost: runs.map((c) => never(c.firstLost)),
    alive: per((c) => c.alive),
    starfaring: per((c) => c.starfaring),
    inward: per((c) => c.inward),
    settled: per((c) => c.settled),
    bornMinds: per((c) => c.bornMinds),
    breakaways: per((c) => c.breakaways),
    ended: per((c) => c.ended),
    tps,
    endedUnder3: runs.reduce((a, c) => a + c.endedUnder3, 0),
    causes: fold((c) => c.causes),
    brinks: fold((c) => c.brinks),
    tpOpened: fold((c) => c.tpOpened),
    firstLostWhy: runs.reduce<Record<string, number>>((acc, c) => {
      const k = c.firstLostWhy < 0 ? 'none' : `${END_NAMES[Math.floor(c.firstLostWhy / 10)]}/${BRINK_NAMES[c.firstLostWhy % 10] ?? 'no brink'}`
      acc[k] = (acc[k] ?? 0) + 1
      return acc
    }, {}),
    changes: runs.map((c) => rate(c, c.rhythm.changes)),
    wide: runs.map((c) => rate(c, c.rhythm.wide)),
    anchored: runs.map(anchoredRate),
    band: runs.map(patternBand),
    floor: runs.map(quietFloor),
    quiet: runs.map(longestQuiet),
    markP50: runs.map((c) => markWindows(c)[0]),
    markP95: runs.map((c) => markWindows(c)[1]),
    markShare: runs.map(markShare),
    probeContacts: runs.map((c) => c.probeContacts),
    firstProbeContact: runs.map((c) => c.firstProbeContact).filter((m) => m >= 0),
    firstContactOfProbeRuns: runs.filter((c) => c.firstProbeContact >= 0).map((c) => c.firstContact),
    markDelay: runs.flatMap((c) => c.markDelay),
    strandedDelay: runs.flatMap((c) => c.strandedDelay),
    marks: runs.map((c) => rate(c, c.rhythm.marks)),
    withWide: runs.map((c) => rate(c, c.rhythm.withWide)),
    patterns: runs.map((c) => rate(c, c.rhythm.patterns)),
    splits: runs.map((c) => rate(c, c.rhythm.splits)),
    settles: runs.map((c) => rate(c, c.rhythm.settles)),
    withChange: runs.map((c) => rate(c, c.rhythm.withChange)),
  }
}

export const spread = (xs: readonly number[], d = 1): string => `${f(quantile(xs, 0.1), d)}/${f(quantile(xs, 0.5), d)}/${f(quantile(xs, 0.9), d)}`

export function lines(s: Summary): string[] {
  const at = (r: Record<number, number[]>, m: number, d = 0): string => spread(r[m] ?? [], d)
  const tps = Object.entries(s.tps)
    .map(([k, v]) => `${k}:${v}`)
    .join(' ')
  const per = (r: Record<number, number>, names: readonly string[]): string =>
    Object.entries(r)
      .map(([k, v]) => `${names[Number(k)] ?? k} ${(v / Math.max(1, s.runs)).toFixed(1)}`)
      .join(', ')
  return [
    `${s.label} (${s.runs} runs, p10/p50/p90)`,
    `  first minds ${spread(s.firstMinds)}  starfarer ${spread(s.firstStarfarer)}  contact ${spread(s.firstContact)}  united ${spread(s.united)}  first lost ${spread(s.firstLost)}`,
    `  alive 45/60/90 ${at(s.alive, 45)} | ${at(s.alive, 60)} | ${at(s.alive, 90)}   starfaring 60/90 ${at(s.starfaring, 60)} | ${at(s.starfaring, 90)}   inward 60/90 ${at(s.inward, 60)} | ${at(s.inward, 90)}`,
    `  born from minds 60/90 ${at(s.bornMinds, 60)} | ${at(s.bornMinds, 90)}   breakaways 60/90 ${at(s.breakaways, 60)} | ${at(s.breakaways, 90)}   ended 60/90 ${at(s.ended, 60)} | ${at(s.ended, 90)}`,
    `  settled lights 45/60/90 ${at(s.settled, 45)} | ${at(s.settled, 60)} | ${at(s.settled, 90)}   ended TP counts ${tps || '-'}   non-physics endings under 3 TPs ${s.endedUnder3}`,
    `  per run to 90 min: endings ${per(s.causes, END_NAMES) || '-'}; brinks ${per(s.brinks, BRINK_NAMES) || '-'}; first lost by ${Object.entries(s.firstLostWhy).map(([k, v]) => `${k} ${v}`).join(', ')}`,
    `  TPs opened per run: ${per(s.tpOpened, TP_NAMES) || '-'}`,
    `  rhythm 37-55 min per 10 s: changes ${spread(s.changes, 2)} (patterns ${spread(s.patterns, 2)}, splits ${spread(s.splits, 2)}, probe marks ${spread(s.marks, 2)}), settles ${spread(s.settles, 2)}, windows with a change ${spread(s.withChange, 2)}; civs of 2+ lights only: changes ${spread(s.wide, 2)}, windows ${spread(s.withWide, 2)}; from the first starfarer for ${GATE_MIN} min ${spread(s.anchored, 2)}`,
    `  gate (${GATE_MIN} min from the first starfarer): pattern band per 10 s ${spread(s.band, 2)}, quiet floor ${spread(s.floor, 2)}, longest quiet s ${spread(s.quiet, 0)}, marks per 10 s window p50 ${spread(s.markP50, 0)} p95 ${spread(s.markP95, 0)}, mark share of place changes ${spread(s.markShare, 2)}`,
    `  contacts opened by a replicator per run ${spread(s.probeContacts, 0)}, first at ${spread(s.firstProbeContact, 1)} min (runs with one ${s.firstProbeContact.length})`,
    `  probes: launch to first mark (game-min) all makers ${spread(s.markDelay, 2)}, stranded makers ${spread(s.strandedDelay, 2)} (n ${s.strandedDelay.length})`,
  ]
}

/* The misses of a pooled summary against TARGETS, on medians. */
export function misses(s: Summary): string[] {
  const out: string[] = []
  const judge = (name: string, xs: readonly number[], range: readonly [number, number]): void => {
    const m = quantile(xs, 0.5)
    if (!(m >= range[0] && m <= range[1])) {
      out.push(`${name} median ${f(m, 2)} outside ${f(range[0], 2)}-${f(range[1], 2)}`)
    }
  }
  judge('first contact', s.firstContact, TARGETS.firstContact)
  judge('a galaxy united', s.united, TARGETS.united)
  judge('first civ lost', s.firstLost, TARGETS.firstLost)
  judge('alive at 60', s.alive[60] ?? [], TARGETS.alive60)
  judge('alive at 90', s.alive[90] ?? [], TARGETS.alive90)
  judge('visible changes per 10 s', s.changes, TARGETS.changesPer10s)
  if (s.endedUnder3 > 0) {
    out.push(`${s.endedUnder3} non-physics endings under 3 TPs`)
  }
  return out
}

/* The round 4 gate per seed, on medians over its salts: the pattern band within TARGETS.changesPer10s and the quiet floor at QUIET_FLOOR or more. */
export function gateMisses(perSeed: readonly Summary[]): string[] {
  const out: string[] = []
  for (const s of perSeed) {
    const band = quantile(s.band, 0.5)
    if (!(band >= TARGETS.changesPer10s[0] && band <= TARGETS.changesPer10s[1])) {
      out.push(`${s.label} pattern band ${f(band, 2)} per 10 s`)
    }
    const floor = quantile(s.floor, 0.5)
    if (!(floor >= QUIET_FLOOR)) {
      out.push(`${s.label} quiet floor ${f(floor, 2)}`)
    }
  }
  return out
}

/* One compact row for the sensitivity table: pooled medians of the judged numbers. */
export function row(s: Summary): string {
  const m = (xs: readonly number[], d = 1): string => f(quantile(xs, 0.5), d)
  return `starfarer ${m(s.firstStarfarer)} contact ${m(s.firstContact)} united ${m(s.united)} lost ${m(s.firstLost)} alive60 ${m(s.alive[60] ?? [], 0)} alive90 ${m(s.alive[90] ?? [], 0)} settled60 ${m(s.settled[60] ?? [], 0)} settled90 ${m(s.settled[90] ?? [], 0)} breakaways90 ${m(s.breakaways[90] ?? [], 0)} changes/10s ${m(s.changes, 2)} (2+ lights ${m(s.wide, 2)}, from first starfarer ${m(s.anchored, 2)}) band ${m(s.band, 2)} floor ${m(s.floor, 2)} quiet ${m(s.quiet, 0)}s marks p50/p95 ${m(s.markP50, 0)}/${m(s.markP95, 0)} share ${m(s.markShare, 2)} probeContacts ${m(s.probeContacts, 0)} first ${m(s.firstProbeContact)} (first contact by a probe in ${s.firstProbeContact.filter((x, i) => x === s.firstContactOfProbeRuns[i]).length} runs) delay p50/p90 ${f(quantile(s.strandedDelay, 0.5), 2)}/${f(quantile(s.strandedDelay, 0.9), 2)}`
}
