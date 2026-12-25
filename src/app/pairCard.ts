import { swarmed } from './portraitLook'
import type { CivLayer } from './civLayer'
import type { PairsNow } from '../render/pairNow'
import { areTouching } from '../render/touchingShape'
import { Flag, Kind } from '../sim/bodies'
import { isBrownDwarf } from '../systems/rareStars'
import type { PairDisplay } from '../systems/pairDisplay'
import { AU_PER_X } from '../systems/constants'
import { farthestOf, nearestOf, pairAnomaly, pairDistanceAU, pairYears, trueShapeOf } from '../systems/pairOrbit'
import type { SunIndex } from '../systems/pairStars'
import { DAY_S } from '../systems/spin'
import type { CardIcon } from '../ui/cardIcons'
import type { LadderStepView } from '../ui/cardLadder'
import { formatSignificant } from '../ui/describeFormat'
import type { CardLines, CardNaming } from '../ui/describeKind'
import { binaryKind, pairPlanetsLine, pairStageText } from '../ui/describeStar'
import { starPath } from '../ui/lifePath'
import { pairSuns, sunsText } from '../ui/massScale'
import type { PairTurn } from '../ui/pairPortrait'
import { periodText, selfCardLine, YEAR_DAYS } from '../ui/selfCardLines'
import type { StarLook } from '../ui/starPortrait'
import { touchPictureOf, type TouchPicture } from '../ui/touchingPortrait'
import type { SunKeysView } from '../ui/sunKeys'
import { formatOrbit } from '../ui/timeScale'
import type { FrameData } from '../worker/protocol'
import { PAIR_WORDS } from './pairCard.constants'
import { pairStarCard, type PairStarCard } from './pairStarCard'
import { SUN_LETTERS, SWING_LEAST } from './pairStarCard.constants'
import { pairFactsAt } from './selfFocus'

export interface PairAsked {
  seed: number
  frame: FrameData
  index: number
  pair: PairDisplay
  /* The planets' clock. */
  t: number
  /* The pair's name, and its naming for the card's title. */
  name: string
  naming?: CardNaming
  pairs?: Pick<PairsNow, 'of'>
  civs?: Pick<CivLayer, 'swarms' | 'hues'>
}

export interface SunCard {
  /* Its lines, with what the body's say of both stars. */
  linesWith(body: CardLines): CardLines
  look: StarLook
  icon: CardIcon
  path: LadderStepView[]
}

/* Both stars of a pair as the card needs them this tick (LB-137): a card for either, and for the pair their picture on their paths, what it says of the two, and their keys. */
export class PairCard {
  private readonly suns: readonly [PairStarCard, PairStarCard]
  private readonly mean: number

  private constructor(
    private readonly k: PairAsked,
    suns: readonly [PairStarCard, PairStarCard],
  ) {
    this.suns = suns
    this.mean = k.pairs?.of(k.frame.id[k.index])?.motion.mean ?? pairAnomaly(k.pair, k.t)
  }

  get pair(): PairDisplay {
    return this.k.pair
  }

  static of(k: PairAsked): PairCard | null {
    const [a, b] = ([0, 1] as const).map((sun) => pairStarCard(k.seed, k.frame, k.index, sun, k.t, k.name, k.naming, k.pairs))
    return a === null || b === null ? null : new PairCard(k, [a, b])
  }

  /* One star: what is its own in the short facts, what both share behind "more". The name is the pair's, so it is given there. */
  sun(sun: SunIndex): SunCard {
    const { seed, frame, index, pair } = this.k
    const card = this.suns[sun]
    const { look } = card
    const kind = look.kind === 'white' ? Kind.WhiteDwarf : Kind.Star
    const own = pairFactsAt(seed, frame, index, sun, false)?.suns[sun]
    const lines: CardLines = { ...card.lines, heat: card.heat, pair: card.pair, feed: this.gasOf(sun) }
    if (lines.naming !== undefined) {
      lines.naming = { ...lines.naming, editable: false }
    }
    if (own !== undefined) {
      lines.spin = selfCardLine(kind, { omega: own.omega, periodS: areTouching(pair) ? this.turnS : own.periodS, pulsar: false }, 0, false)
    }
    if (pair.stage === 'commonEnvelope') {
      lines.life = undefined
    }
    return {
      linesWith: ({ metals, metalsTip, barren, notes }) => ({ ...lines, metals, metalsTip, barren, notes }),
      /* The body its close-up shows is of both. */
      look: areTouching(pair) ? this.look : sun === 0 && pair.regime !== 'close' ? this.plated(look) : look,
      icon: kind === Kind.WhiteDwarf ? 'dwarf' : isBrownDwarf(sun === 0 ? pair.mA : pair.mB) ? 'brown' : 'star',
      path: starPath({ kind, flags: look.kind === 'giant' ? Flag.Giant : 0, mass: sun === 0 ? pair.mA : pair.mB, heart: false }),
    }
  }

  /* The pair: both masses, how they circle and what one takes from the other, on the lines of its body. */
  whole(lines: CardLines, planets: boolean): CardLines {
    const { pair } = this.k
    const { a, b } = pairSuns(pair)
    const shape = trueShapeOf(pair)
    const [near, far] = [nearestOf(shape) * AU_PER_X, farthestOf(shape) * AU_PER_X]
    return {
      ...lines,
      kind: binaryKind(pair),
      pair: planets ? pairPlanetsLine(pair) : undefined,
      stage: pairStageText(pair, this.giant) ?? lines.stage,
      life: undefined,
      spin: undefined,
      two: {
        masses: [PAIR_WORDS.suns(sunsText(a)), PAIR_WORDS.suns(sunsText(b))],
        apart: PAIR_WORDS.apart(formatSignificant(pairDistanceAU(pair, this.mean))),
        turn: areTouching(pair) ? periodText(this.turnS) : formatOrbit(pairYears(pair)),
        story: pair.stage === 'commonEnvelope' || areTouching(pair) ? [this.between()] : [this.between(), far - near < SWING_LEAST * far ? PAIR_WORDS.even : PAIR_WORDS.swing(formatSignificant(near), formatSignificant(far))].filter((line) => line !== ''),
        line: this.suns[0].pair,
      },
    }
  }

  get look(): StarLook {
    const { pair } = this.k
    const [a, b] = this.suns
    const { e, omega, shareA } = trueShapeOf(pair)
    const turn: PairTurn = { e, omega, shareA, mean: this.mean, flow: pair.stage === 'accreting', sunk: pair.stage === 'commonEnvelope' }
    const inside = pair.regime === 'close'
    const look: StarLook = { ...a.look, pair: { look: b.look, close: turn.sunk, inside, turn, touch: this.touch } }
    /* The swarm of a wider pair is round A alone, and is shown on A's card. */
    return inside ? this.plated(look) : look
  }

  keys(current: SunIndex | null): SunKeysView {
    const [a, b] = this.suns
    const touch = this.touch
    return { current, whole: touch === undefined ? undefined : { ...a.look, pair: { look: b.look, close: false, touch } }, suns: this.suns.map(({ lines, look }) => ({ name: lines.title, look })) }
  }

  /* The time of one turn, in seconds: two that share a skin turn round themselves as they go round. */
  private get turnS(): number {
    return pairYears(this.k.pair) * YEAR_DAYS * DAY_S
  }

  private get touch(): TouchPicture | undefined {
    return touchPictureOf(this.k.pair, this.k.frame.id[this.k.index], this.giant)
  }

  private get giant(): boolean {
    return (this.k.frame.flags[this.k.index] & Flag.Giant) !== 0
  }

  private between(): string {
    const { stage } = this.k.pair
    return stage === 'commonEnvelope' ? PAIR_WORDS.envelope : stage === 'accreting' ? PAIR_WORDS.feeds : stage === 'wdStar' ? PAIR_WORDS.dead : areTouching(this.k.pair) ? PAIR_WORDS.touching : ''
  }

  private gasOf(sun: SunIndex): string | undefined {
    const { stage } = this.k.pair
    return stage === 'commonEnvelope' ? PAIR_WORDS.inCloud(SUN_LETTERS[sun === 0 ? 1 : 0]) : stage !== 'accreting' ? undefined : sun === 0 ? PAIR_WORDS.feedsOnB : PAIR_WORDS.fedToA
  }

  private plated(look: StarLook): StarLook {
    const { seed, frame, index, civs } = this.k
    return swarmed(look, seed, frame, index, civs)
  }
}
