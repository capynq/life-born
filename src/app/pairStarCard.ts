import { whiteDwarfTempK } from '../render/closeRemnant'
import type { PairsNow } from '../render/pairNow'
import type { SunFacts } from '../render/sunFacts'
import { sharedTempK, touchLookOf } from '../render/touchingLook'
import { areTouching } from '../render/touchingShape'
import { Flag, Kind } from '../sim/bodies'
import type { PairDisplay } from '../systems/pairDisplay'
import { AU_PER_X } from '../systems/constants'
import { farthestOf, nearestOf, pairAnomaly, pairDistanceAU, pairYears, trueShapeOf } from '../systems/pairOrbit'
import { progenitorOf, type SunIndex } from '../systems/pairStars'
import { starTempK } from '../systems/spin'
import type { CardLines, CardNaming } from '../ui/describeKind'
import { formatCount, formatSignificant } from '../ui/describeFormat'
import { cardLines } from '../ui/describeStar'
import { starMarks } from '../render/rare/markBook'
import { cardMarks } from '../ui/markedStar'
import { rareStarLines } from '../ui/rareWords'
import { starLook, type StarLook } from '../ui/starPortrait'
import { formatOrbit, formatYears, yearsOf } from '../ui/timeScale'
import type { FrameData } from '../worker/protocol'
import { GIANT_K, HEAT_STEP_K, PAIR_CARD_TEXT, SWING_LEAST } from './pairStarCard.constants'
import { pairFactsAt } from './selfFocus'
import { sunName } from './sunName'

/* All a card says of one star of a pair (LB-137): the rows a lone star has, each its own, its heat, its picture, and one line on the two together. */
export interface PairStarCard {
  lines: CardLines
  heat: string
  look: StarLook
  pair: string
}

/* The distance and the turn of a pair; `mean` is where they stand on their path. */
export function pairTogetherLine(pair: PairDisplay, mean: number): string {
  const shape = trueShapeOf(pair)
  const [nearest, farthest] = [nearestOf(shape) * AU_PER_X, farthestOf(shape) * AU_PER_X]
  const line = PAIR_CARD_TEXT.together(formatSignificant(pairDistanceAU(pair, mean)), formatOrbit(pairYears(pair)))
  return farthest - nearest < SWING_LEAST * farthest ? line : `${line} · ${PAIR_CARD_TEXT.swing(formatSignificant(nearest), formatSignificant(farthest))}`
}

function linesOf(star: SunFacts, age: number, name: string, naming: CardNaming | undefined, touching: boolean): CardLines {
  const own = naming === undefined ? undefined : { ...naming, name }
  if (!star.dwarf) {
    return { ...rareStarLines(cardLines(Kind.Star, star.mass, star.giant ? Flag.Giant : 0, age, star.life, own), touching ? undefined : starMarks.of(star.id), true), title: name }
  }
  /* Both stars are as old as each other: its years are counted from their one birth. */
  const lines = cardLines(Kind.WhiteDwarf, star.mass, 0, star.age, 0, own, { progenitor: progenitorOf(star.mass) })
  return { ...lines, title: name, age: PAIR_CARD_TEXT.age(formatYears(yearsOf(age))) }
}

/* The card of star `sun` of the pair at a frame index, null when the body is no pair. `name` is the pair's and `t` the planets' clock. The facts are those its close-up is drawn from. */
export function pairStarCard(seed: number, frame: FrameData, index: number, sun: SunIndex, t: number, name: string, naming?: CardNaming, pairs?: Pick<PairsNow, 'of'>): PairStarCard | null {
  const facts = pairFactsAt(seed, frame, index, sun, false)
  if (facts === null) {
    return null
  }
  const star = facts.suns[sun]
  /* A half of two that share a skin wears that skin, and nothing of its own. */
  const touching = areTouching(facts.pair)
  const own = { id: star.id, omega: star.omega, disc: null, marks: star.dwarf || touching ? undefined : cardMarks(star.id) }
  const giant = touching ? facts.suns.some((one) => one.giant) : star.giant
  const kelvin = star.dwarf ? whiteDwarfTempK(star.age) : giant ? GIANT_K : touching ? sharedTempK(facts.pair) : starTempK(star.mass)
  const lines = linesOf(star, frame.age[index], sunName(name, sun), naming, touching)
  if (star.dwarf) {
    lines.stage = star.deadFor === null ? undefined : PAIR_CARD_TEXT.dead(formatYears(yearsOf(star.deadFor)))
  }
  const look = star.dwarf ? starLook(Kind.WhiteDwarf, 0, star.mass, star.age, 0, own) : starLook(Kind.Star, star.giant ? Flag.Giant : 0, star.mass, star.age, 0, own)
  if (touching && look.face !== undefined) {
    const { kind, spots } = touchLookOf(facts.pair, frame.id[index], giant)
    look.face = { ...look.face, shared: true, surface: { kind, spots, oblate: 0, seed: star.id } }
  }
  return {
    lines,
    heat: PAIR_CARD_TEXT.heat(formatCount(Math.round(kelvin / HEAT_STEP_K) * HEAT_STEP_K)),
    look,
    pair: pairTogetherLine(facts.pair, pairs?.of(frame.id[index])?.motion.mean ?? pairAnomaly(facts.pair, t)),
  }
}
