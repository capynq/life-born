import { STELLAR } from '../config'
import { Kind } from '../sim/bodies'
import { isBrownDwarf } from '../systems/rareStars'
import { type CardIcon, cardIconUrl } from './cardIcons'
import { type LadderState, type LadderStepView, ladderWord } from './cardLadder'
import { stageOf } from './describeKind'
import { castOutTips, fallTips, LIFE_PATH_TIP } from './lifePathText'

export interface PathSource {
  kind: number
  flags: number
  /* The mass that decides how it ends: of a pair, the one star's own. */
  mass: number
  /* A galaxy's central hole. */
  heart: boolean
}

type PathIcon = keyof typeof LIFE_PATH_TIP

function step(icon: CardIcon, text: string, state: LadderState): LadderStepView {
  return { icon: cardIconUrl(icon, state === 'off'), tip: text + ladderWord(state), state }
}

function endOf(mass: number): PathIcon {
  return mass < STELLAR.wdMax ? 'dwarf' : mass < STELLAR.nsMax ? 'neutron' : 'hole'
}

/* A star's way from gas to what it leaves, as the card's ladder of pictures (LB-135), with where the body stands on it: the end ahead of a living star follows from its mass, as the sim decides it. */
export function starPath({ kind, flags, mass, heart }: PathSource): LadderStepView[] {
  let path: PathIcon[]
  let now: PathIcon
  if (kind === Kind.Star && isBrownDwarf(mass)) {
    path = ['cloud', 'brown']
    now = 'brown'
  } else if (kind === Kind.Star) {
    path = ['cloud', 'star', 'giant', endOf(mass)]
    now = stageOf(kind, flags) === 'red giant' ? 'giant' : 'star'
  } else if (kind === Kind.WhiteDwarf || kind === Kind.NeutronStar || kind === Kind.BlackHole) {
    now = kind === Kind.WhiteDwarf ? 'dwarf' : kind === Kind.NeutronStar ? 'neutron' : heart ? 'galaxy' : 'hole'
    path = ['cloud', 'star', 'giant', ...(heart ? (['hole'] as const) : []), now]
  } else {
    path = ['cloud', 'star']
    now = 'cloud'
  }
  const at = path.indexOf(now)
  return path.map((icon, k) => step(icon, LIFE_PATH_TIP[icon], k < at ? 'on' : k === at ? 'now' : 'off'))
}

/* A lost world's way: its star, its place there, and adrift. */
export function roguePath(origin: string, cause: string): LadderStepView[] {
  const tips = castOutTips(origin, cause)
  return [step('star', tips.star, 'on'), step('world', tips.world, 'on'), step('rogue', tips.rogue, 'now')]
}

/* A falling comet: itself, the shield in its way if there is one, and the world it is to meet, drawn as it is. */
export function fallPath(target: string, shielded: boolean, globe?: HTMLCanvasElement): LadderStepView[] {
  const tips = fallTips(target)
  return [step('comet', tips.comet, 'now'), ...(shielded ? [step('shield', tips.shield, 'off')] : []), { ...step('world', tips.world, 'off'), picture: globe }]
}
