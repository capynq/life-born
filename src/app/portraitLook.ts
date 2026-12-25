import { PLATE_TABLES } from '../render/plateTables'
import { plateLookOf } from '../render/swarmStars'
import { holdsSwarm, swarmTone } from '../render/swarmSize'
import { pairRoles } from '../render/selfKind'
import { Flag, Kind } from '../sim/bodies'
import { livingIsB, pairAt } from '../systems/pairDisplay'
import { cardMarks } from '../ui/markedStar'
import { holeLook, neutronLook, starLook, type StarLook } from '../ui/starPortrait'
import { touchPictureOf } from '../ui/touchingPortrait'
import { neutronAxis, neutronPhase } from '../render/neutronStar'
import { remnantBook } from '../render/remnantBook'
import { holeFactsOf, neutronFactsOf } from '../render/remnantFacts'
import { holeAxis } from '../systems/holeAxis'
import type { FrameData } from '../worker/protocol'
import type { CivLayer } from './civLayer'
import { COMPANION_SALT } from '../render/pairs'
import { PAIR_DWARF_COOLING_AGE } from '../systems/pairOrbit.constants'
import { rogueKindAt } from '../render/smallBodies'
import { hostForming, hostSystemId } from '../systems/lost'
import { systemOfStar } from '../systems'
import { rotationNow } from '../systems/spin'
import { discPhaseOf } from './selfFocus'
import { hueOrFixed } from './swarmScene'

/* The card portrait of a body, drawn as its close-up draws it (a swarmed star inside its plates, plain until their tables are built, so a card never waits on them): a pair shows its primary component (a white dwarf where the stage says it died, else the star at its own mass, not the pair's total) with its companion beside it at the companion's own mass (LB-127), touching inside a shared envelope; a remnant its cooling age, a rogue planet its cold globe. */
export function portraitLookOf(seed: number, frame: FrameData, index: number, civs?: Pick<CivLayer, 'swarms' | 'hues'>, realTime = performance.now() / 1000): StarLook {
  return swarmed(bodyLookOf(seed, frame, index, realTime), seed, frame, index, civs)
}

/* The same look inside the plates of its swarm, if it has one. */
export function swarmed(look: StarLook, seed: number, frame: FrameData, index: number, civs?: Pick<CivLayer, 'swarms' | 'hues'>): StarLook {
  const id = frame.id[index]
  const mark = civs?.swarms.of(id)
  if (civs === undefined || mark === undefined || !holdsSwarm(frame.kind[index]) || !PLATE_TABLES.ready) {
    return look
  }
  const pair = frame.kind[index] === Kind.Star ? pairAt(seed, frame, index, id) : null
  const tone = swarmTone(look.kind === 'white', look.kind === 'giant', pair === null ? frame.mass[index] : pair.mA)
  const hue = mark.civ < 0 ? -1 : hueOrFixed(civs.hues, mark.civ)
  return { ...look, swarm: plateLookOf({ swarmHue: new Map([[mark.civ, hue]]), swarmSpin: 0 }, id, mark, tone) }
}

function bodyLookOf(seed: number, frame: FrameData, index: number, realTime: number): StarLook {
  const kind = frame.kind[index]
  const id = frame.id[index]
  if (kind === Kind.BlackHole) {
    return holeLook(remnantBook.hole(id, holeFactsOf(frame, index, holeAxis(seed, id, frame.epochTime)), realTime))
  }
  if (kind === Kind.NeutronStar) {
    return neutronLook({ axis: neutronAxis(id), shown: remnantBook.neutron(id, neutronFactsOf(frame, index), realTime, neutronPhase(id)) })
  }
  if (kind === Kind.Planet) {
    return { ...starLook(kind, 0, 0), rogue: rogueKindAt(seed, hostSystemId(frame, index), frame.rogueIdx[index]) }
  }
  const flags = frame.flags[index]
  const age = frame.age[index]
  if (kind !== Kind.Star) {
    return starLook(kind, flags, frame.mass[index], age, 0, { id, omega: 0, disc: null })
  }
  const pair = pairAt(seed, frame, index, id)
  const marks = cardMarks(id)
  const mass = pair?.mA ?? frame.mass[index]
  const forming = hostForming(frame, index)
  const { omega } = rotationNow(kind, mass, age, frame.life[index], frame.rot[index], frame.rotAge[index])
  const facts = { id, omega, disc: forming === 0 ? null : discPhaseOf(systemOfStar(seed, hostSystemId(frame, index)), forming) }
  if (pair === null) {
    return starLook(kind, flags, mass, age, 0, { ...facts, marks })
  }
  const companion = { look: starLook(Kind.Star, livingIsB(pair) ? flags : 0, pair.mB, age, 0, { id: id ^ COMPANION_SALT, omega, disc: null, marks: cardMarks(id ^ COMPANION_SALT) }), close: pair.stage === 'commonEnvelope', inside: pair.regime === 'close', touch: touchPictureOf(pair, id, (flags & Flag.Giant) !== 0) }
  if (pairRoles(pair.stage).a === 'whiteDwarf') {
    return { ...starLook(Kind.WhiteDwarf, 0, mass, PAIR_DWARF_COOLING_AGE, 0, { ...facts, omega: 0 }), pair: companion }
  }
  return { ...starLook(kind, flags, mass, age, 0, { ...facts, disc: null, marks }), pair: companion }
}
