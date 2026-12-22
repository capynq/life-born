import { FEED_FROM, SIP_FROM } from '../render/remnant.constants'
import { holeVersion, type HoleVersion, type NeutronParts, type NeutronVersion } from '../render/remnantLook'
import { Kind } from '../sim/bodies'
import { kindName, type CardLines } from './describeKind'
import { HOLE_FLOW, HOLE_NOTES, HOLE_WORDS, NEUTRON_NOTES, NEUTRON_STAGES, NEUTRON_WORDS, SPIN_LINE, WORD_HOLD, WORDS_KEPT } from './remnantWords.constants'
import { feedingText, neutronSpinText } from './selfCardLines'
import { lowerFirst } from './sentence'
import { formatYears, yearsOf } from './timeScale'

const FEED_RANK: Record<HoleVersion, number> = { quiet: 0, sipping: 1, feeding: 2, jets: 2, torn: 2 }

function shows<V>(strength: number, version: V, held: V | undefined): boolean {
  return strength >= (held === undefined ? WORD_HOLD.first : held === version ? WORD_HOLD.keep : WORD_HOLD.take)
}

/* Which version of a hole the strengths it is drawn with show, `held` being the one last said of it. */
export function holeKindOf(shown: { lambda: number; jet: number; torn: number }, held?: HoleVersion): HoleVersion {
  const passes = (from: number, rank: number): boolean => Math.abs(shown.lambda) * (held === undefined ? 1 : FEED_RANK[held] >= rank ? WORD_HOLD.slack : 1 / WORD_HOLD.slack) >= from
  const lambda = passes(FEED_FROM, 2) ? FEED_FROM : passes(SIP_FROM, 1) ? SIP_FROM : 0
  return holeVersion({ lambda, jet: shows(shown.jet, 'jets', held), torn: shows(shown.torn, 'torn', held) })
}

/* The same for a neutron star: the part that sets its picture apart names it. */
export function neutronKindOf(parts: Readonly<NeutronParts>, held?: NeutronVersion): NeutronVersion {
  if (shows(1 - parts.hot, 'quiet', held)) {
    return 'quiet'
  }
  if (shows(parts.ring, 'spunUp', held)) {
    return 'spunUp'
  }
  if (shows(parts.wings, 'magnetar', held)) {
    return 'magnetar'
  }
  return shows(parts.nebula, 'newborn', held) ? 'newborn' : 'pulsar'
}

function hold<V>(held: Map<number, V>, id: number, version: V): V {
  held.delete(id)
  held.set(id, version)
  if (held.size > WORDS_KEPT) {
    held.delete(held.keys().next().value!)
  }
  return version
}

export interface ShownRemnant {
  hole?: { lambda: number; jet: number; torn: number }
  neutron?: Readonly<NeutronParts>
}

/* What was last said of each body, so that the card, the hover text and the saved list say the same. */
export class RemnantWords {
  private readonly holes = new Map<number, HoleVersion>()
  private readonly stars = new Map<number, NeutronVersion>()

  hole(id: number, shown: { lambda: number; jet: number; torn: number }): HoleVersion {
    return hold(this.holes, id, holeKindOf(shown, this.holes.get(id)))
  }

  neutron(id: number, parts: Readonly<NeutronParts>): NeutronVersion {
    return hold(this.stars, id, neutronKindOf(parts, this.stars.get(id)))
  }

  /* The name of a body as it is drawn now, for a hover or a list: a neutron star's kind, a black hole and what it is doing. None for anything not drawn as a remnant. */
  nameOf(id: number, shown: ShownRemnant): string | undefined {
    if (shown.neutron !== undefined) {
      return NEUTRON_WORDS[this.neutron(id, shown.neutron)]
    }
    return shown.hole === undefined ? undefined : `${kindName(Kind.BlackHole)} · ${lowerFirst(HOLE_WORDS[this.hole(id, shown.hole)])}`
  }
}

export const remnantWords = new RemnantWords()

/* The figure follows the drawn disc; while jets or a torn star light it, the disc is brighter than its feeding, so there it is given only as far as the sim's own feed carries it. */
export function holeFlowLine(version: HoleVersion, shownLambda: number, feed: number): string {
  const figure = (jets: boolean): string => `${HOLE_FLOW.figure} ${feedingText(Math.max(Math.abs(shownLambda), FEED_FROM), jets)}`
  if (version === 'feeding') {
    return figure(false)
  }
  return version === 'jets' && Math.abs(feed) >= FEED_FROM ? figure(true) : HOLE_FLOW[version]
}

export function describeHole(lines: CardLines, version: HoleVersion, shownLambda: number, feed: number): void {
  lines.feed = HOLE_WORDS[version]
  lines.remnant = HOLE_NOTES[version]
  lines.spin = holeFlowLine(version, shownLambda, feed)
}

/* "Beaming" only while a beam is drawn (a spun-up star's is the wide fan), and "no longer" only once none is. */
export function neutronSpinLine(version: NeutronVersion, parts: Readonly<NeutronParts>, periodS: number): string {
  const drawn = Math.max(parts.beam, parts.fan) >= WORD_HOLD.keep
  const spin = `${SPIN_LINE.lead} ${neutronSpinText(periodS)}`
  if (version === 'quiet') {
    return drawn ? spin : `${spin} · ${SPIN_LINE.silent}`
  }
  return drawn && version !== 'magnetar' ? `${spin} · ${SPIN_LINE.beaming}` : spin
}

export function describeNeutron(lines: CardLines, version: NeutronVersion, parts: Readonly<NeutronParts>, periodS: number, age: number): void {
  const word = NEUTRON_WORDS[version]
  if (lines.naming === undefined) {
    lines.title = word
  } else {
    lines.kind = word
  }
  if (lines.stage !== undefined) {
    lines.stage = `Stage ${NEUTRON_STAGES[version]} for ${formatYears(yearsOf(age))}`
  }
  lines.remnant = NEUTRON_NOTES[version]
  lines.spin = neutronSpinLine(version, parts, periodS)
}
