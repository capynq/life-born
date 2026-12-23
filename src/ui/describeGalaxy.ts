import type { LiveGalaxy } from '../galaxies/measure'
import type { MetalBands } from '../galaxies/metalBands'
import type { CentralHoleFacts } from '../galaxies/centralHole'
import { ageAt, formatYears, formatYearsShort, yearsOf, type CosmicClock } from './timeScale'
import type { ChronicleEntry, ChronicleView } from '../galaxies/chronicle'
import { say } from './messages'
import { formatCount } from './describeFormat'
import { sunsWords } from './massScale'
import { lowerFirst } from './sentence'
import type { CardNaming } from './describeKind'

export const SPARK_W = 64

export const SPARK_H = 12

export const HISTORY_ROWS = 6

export interface GalaxyHistoryRow {
  age: number
  time: string
  text: string
}

export interface GalaxyHistory {
  since?: string
  sinceAge?: number
  points: readonly { t: number; v: number }[]
  rows: readonly GalaxyHistoryRow[]
}

export interface SparkColumn {
  x: number
  y: number
  h: number
}

export interface GalaxyCardLines {
  title: string
  naming?: CardNaming
  type: string
  typeTip?: string
  members: string
  stars: string
  mass: string
  planets: string
  habitable: string
  age: string
  dark?: string
  hole?: string
  halo?: string
  history?: GalaxyHistory
  metals?: MetalBands
  band?: string
  ice?: string
  minds?: string
  /* The card's counts as bare numbers, for beside their pictures. */
  tally?: { stars: string; habitable: string; ice: string; minds: string }
}

/* What the sim's record of the galaxy counts inside its halo; the card shows these once the page galaxy is linked to a record. */
export interface GalaxyRecordCounts {
  stars: number
  remnants: number
  holes: number
}

export interface HaloFacts {
  mass: number
  stellarMass: number
}

const FULL_NOTE = 'at its feeding limit'

const DISC_GLOSS = 'A flat disc, most of its stars turning the same way'

/* Only what the page measures: a one-way turn for the disc family, the shape of the cloud otherwise. The arms are painted, so the words speak of the turn alone. */
const MORPH_GLOSS: Partial<Record<string, string>> = {
  disc: DISC_GLOSS,
  spiral: DISC_GLOSS,
  elliptical: 'A round ball of stars, with no common turn',
  irregular: 'No clear disc or round shape',
}

function countOf(value: number, word: string): string {
  return `${formatCount(value)} ${value === 1 ? word : `${word}s`}`
}

/* Galaxy scale: the measured sum, each light counting for about 100 million stars and a central hole at its own scale; the sim's own ratios (dark halo, hole share) stay on game mass. */
function sunsPhrase(galaxySuns: number): string {
  return `${sunsWords(Math.round(galaxySuns))} Suns`
}

export function galaxyCardLines(
  identity: { name: string; tag: string },
  morph: string,
  live: Pick<LiveGalaxy, 'stars' | 'whiteDwarfs' | 'neutronStars' | 'blackHoles' | 'galaxySuns' | 'planets' | 'habitable' | 'age'>,
  halo?: HaloFacts,
  hole?: CentralHoleFacts,
  outer?: number,
  history?: GalaxyHistory,
  record?: GalaxyRecordCounts,
): GalaxyCardLines {
  const counts = record ?? { stars: live.stars, remnants: live.whiteDwarfs + live.neutronStars, holes: live.blackHoles }
  const gloss = MORPH_GLOSS[(morph.split(' ').pop() ?? '').toLowerCase()]
  const since = history?.since === undefined ? '' : ` · since ${history.since}`
  const lines: GalaxyCardLines = {
    title: `${identity.name} · ${identity.tag}`,
    type: `Type ${lowerFirst(morph)}${since}`,
    typeTip: gloss,
    members: `${countOf(counts.stars, 'star')} · ${countOf(counts.remnants, 'dead star')} · ${countOf(counts.holes, 'black hole')}`,
    stars: `About ${countOf(counts.stars, 'star')}`,
    mass: `Stellar mass about ${sunsPhrase(live.galaxySuns)}`,
    planets: `Planets ${formatCount(live.planets)}`,
    habitable: `Habitable worlds ${formatCount(live.habitable)}`,
    age: `Age ${formatYears(yearsOf(live.age))}`,
    tally: { stars: formatCount(counts.stars), habitable: formatCount(live.habitable), ice: '', minds: '' },
  }
  if (halo !== undefined && halo.stellarMass > 0) {
    lines.dark = `Dark halo ${(halo.mass / halo.stellarMass).toFixed(1)}× its stars`
  }
  if (hole !== undefined && hole.stellarMass > 0) {
    const share = `Black hole pulls like ${Math.min(100, Math.round((100 * hole.mass) / hole.stellarMass))}% of its stars`
    lines.hole = hole.full ? `${share} · ${FULL_NOTE}` : share
  }
  if (outer !== undefined) {
    lines.halo = `${countOf(outer, 'member')} in the outer halo`
  }
  if (history !== undefined) {
    lines.history = history
  }
  return lines
}

type CoreEntry = Extract<ChronicleEntry, { kind: 'core' }>

type BurstEntry = Extract<ChronicleEntry, { kind: 'burst' }>

function rowAt(at: number, clock: CosmicClock, text: string): GalaxyHistoryRow {
  const age = ageAt(at, clock)
  return { age, time: formatYearsShort(yearsOf(age)), text }
}

function ordinalOf(n: number): string {
  const tens = n % 100
  if (tens >= 11 && tens <= 13) {
    return `${n}th`
  }
  const suffix: Record<number, string> = { 1: 'st', 2: 'nd', 3: 'rd' }
  return `${n}${suffix[n % 10] ?? 'th'}`
}

function coreRow(newest: CoreEntry, cores: readonly CoreEntry[], clock: CosmicClock): GalaxyHistoryRow {
  if (cores.length === 1) {
    return rowAt(newest.time, clock, say('coreAwakens', newest.name).text)
  }
  const ago = formatYearsShort(yearsOf(clock.time - newest.time))
  return rowAt(newest.time, clock, `Core awakened ${cores.length} times · last ${ago} ago`)
}

function burstRow(newest: BurstEntry, bursts: readonly BurstEntry[], clock: CosmicClock): GalaxyHistoryRow {
  if (bursts.length === 1) {
    return rowAt(newest.time, clock, say('galaxyBursts', newest.name).text)
  }
  const before = bursts[bursts.length - 2]
  const size = before.births > 0 && newest.births > 0 ? `${Number((newest.births / before.births).toPrecision(2))}× the last` : `${newest.births} new stars`
  return rowAt(newest.time, clock, `The ${ordinalOf(bursts.length)} burst, ${size}`)
}

function historyRows(timeline: readonly ChronicleEntry[], clock: CosmicClock): GalaxyHistoryRow[] {
  const cores = timeline.filter((e): e is CoreEntry => e.kind === 'core' && e.awake)
  const bursts = timeline.filter((e): e is BurstEntry => e.kind === 'burst')
  const rows: GalaxyHistoryRow[] = []
  let coreShown = false
  let burstShown = false
  for (let i = timeline.length - 1; i >= 0 && rows.length < HISTORY_ROWS; i--) {
    const e = timeline[i]
    if (e.kind === 'core') {
      if (e.awake && !coreShown) {
        coreShown = true
        rows.push(coreRow(e, cores, clock))
      }
    } else if (e.kind === 'burst') {
      if (!burstShown) {
        burstShown = true
        rows.push(burstRow(e, bursts, clock))
      }
    } else {
      rows.push(rowAt(e.time, clock, plainText(e)))
    }
  }
  return rows
}

function plainText(e: Exclude<ChronicleEntry, CoreEntry | BurstEntry>): string {
  switch (e.kind) {
    case 'born':
      return say('galaxyForms', e.name).text
    case 'type':
      return say('galaxyBecomes', e.name, e.to).text
    case 'merge':
      return say('galaxyMerging', e.name, e.absorbed).text
  }
}

export function galaxyHistory(view: ChronicleView, clock: CosmicClock): GalaxyHistory {
  const sinceAge = ageAt(view.typeSince, clock)
  const rows = historyRows(view.timeline, clock)
  return {
    since: formatYearsShort(yearsOf(sinceAge)),
    sinceAge,
    points: view.samples.map((s) => ({ t: s.t, v: s.stars })),
    rows,
  }
}

export function sparkColumns(points: readonly { t: number; v: number }[], width = SPARK_W, height = SPARK_H): SparkColumn[] {
  if (points.length === 0) {
    return []
  }
  const t0 = points[0].t
  const t1 = points[points.length - 1].t
  let lo = Number.POSITIVE_INFINITY
  let hi = Number.NEGATIVE_INFINITY
  for (const p of points) {
    lo = Math.min(lo, p.v)
    hi = Math.max(hi, p.v)
  }
  const columns: SparkColumn[] = []
  let k = 0
  for (let x = 0; x < width; x++) {
    const t = t1 > t0 ? t0 + (x / (width - 1)) * (t1 - t0) : t0
    while (k + 1 < points.length && points[k + 1].t <= t) {
      k++
    }
    const h = hi > lo ? Math.round(((points[k].v - lo) / (hi - lo)) * (height - 1)) + 1 : Math.ceil(height / 2)
    columns.push({ x, y: height - h, h })
  }
  return columns
}
