import { LIFE_CAUSE } from '../systems/life'
import { formatYearsShort, yearsOf } from './timeScale'
import { capitalise, lowerFirst } from './sentence'

/* What the page says about a world's life (LB-7). The sim's row is the truth; the words here are the story a card, a tooltip and a toast tell, one short line per kind with the numbers kept for More. */
export interface LifeState {
  mode: number
  rung: number
  since: number
  endedAt: number
  /* Why the last spell ended (LIFE_CAUSE), when the row says. */
  cause?: number
}

export interface LifeLoss {
  cause: number
  time: number
}

const RUNG_WORD: Readonly<Record<number, string>> = {
  1: 'Microbes live here',
  2: 'Sun-eating microbes',
  3: 'Oxygen skies',
  4: 'Complex cells',
  5: 'Many-celled life',
  6: 'Life on land',
  7: 'Minds have risen',
}

const ICE_STEP: Readonly<Record<number, number>> = { 1: 1, 4: 2, 5: 3, 7: 4 }
const SURFACE_STEPS = 7
const ICE_STEPS = 4
const UNDER_ICE_MODE = 2
const MINDS = 7
const MICROBIAL_TOP = 3
const COMPLEX_TOP = 6

const CAUSE_TEXT: Readonly<Record<number, string>> = {
  [LIFE_CAUSE.star]: 'Its star changed',
  [LIFE_CAUSE.impact]: 'An impact',
  [LIFE_CAUSE.merger]: 'A star merger',
  [LIFE_CAUSE.hand]: 'Your hand',
  [LIFE_CAUSE.peopleEnded]: 'The end of its people',
}

export function lifeWord(rung: number): string {
  return RUNG_WORD[rung] ?? ''
}

/* The word a world's life goes by, with where it lives when that is under the ice; '' for no life. */
export function lifeStory(state: Pick<LifeState, 'mode' | 'rung'> | undefined): string {
  if (state === undefined || state.rung < 1) {
    return ''
  }
  if (state.mode !== UNDER_ICE_MODE) {
    return lifeWord(state.rung)
  }
  if (state.rung === MINDS) {
    return 'Minds under the ice'
  }
  return state.rung === 1 ? 'Microbes under the ice' : `${lifeWord(state.rung)} under the ice`
}

/* The strip's tint group: 1 microbes through oxygen, 2 complex life through land, 3 minds, 0 none. */
export function lifeTintOf(rung: number): number {
  if (rung < 1) {
    return 0
  }
  return rung <= MICROBIAL_TOP ? 1 : rung <= COMPLEX_TOP ? 2 : 3
}

export function isMinds(rung: number): boolean {
  return rung === MINDS
}

export function lifeLossText(cause: number): string {
  return CAUSE_TEXT[cause] ?? CAUSE_TEXT[LIFE_CAUSE.star]
}

export interface LifeCardLines {
  story?: string
  step?: string
  span?: string
}

/* The default story line and the two More rows of a planet card. `epochNow` and `gameNow` are the frame's clocks: the row's times are epoch seconds and a loss is stamped in game seconds. */
export function lifeCardLines(state: LifeState | undefined, loss: LifeLoss | undefined, epochNow: number, gameNow: number): LifeCardLines {
  if (state !== undefined && state.rung >= 1) {
    const steps = state.mode === UNDER_ICE_MODE ? ICE_STEPS : SURFACE_STEPS
    const at = state.mode === UNDER_ICE_MODE ? (ICE_STEP[state.rung] ?? state.rung) : state.rung
    return { story: lifeStory(state), step: `Life step ${at} of ${steps}`, span: spanText(state, epochNow) }
  }
  if (loss !== undefined) {
    const ago = formatYearsShort(yearsOf(gameNow - loss.time))
    return { story: 'Life ended', step: `Life ended ${ago} ago · ${lowerFirst(lifeLossText(loss.cause))}`, ...(state === undefined ? {} : { span: spanText(state, epochNow) }) }
  }
  if (state === undefined) {
    return {}
  }
  return { step: state.mode !== 0 ? 'No life yet' : endedByHand(state) ? 'No longer habitable · your hand' : '', span: spanText(state, epochNow) }
}

/* With a living people on the world the story names them, and the lines under it speak of the wild life. Minds are a people already, so those words stand. */
export function peopledLife(lines: LifeCardLines, people: string | undefined): LifeCardLines {
  const minds = lines.story === lifeWord(MINDS) || lines.story === lifeStory({ mode: UNDER_ICE_MODE, rung: MINDS })
  if (people === undefined || minds || (lines.story === undefined && lines.step === undefined)) {
    return lines
  }
  const step = lines.step?.replace(/^Life /, 'Wild life ').replace('No life yet', 'No wild life yet')
  return { ...lines, story: capitalise(`${people} live here`), ...(step === undefined ? {} : { step }) }
}

/* A lifeless spell your climate nudge ended (LB-8). */
function endedByHand(state: LifeState): boolean {
  return state.endedAt >= 0 && state.cause === LIFE_CAUSE.hand
}

function spanText(state: LifeState, epochNow: number): string {
  if (state.mode === 0) {
    return state.endedAt < 0 ? '' : `Was habitable for ${formatYearsShort(yearsOf(state.endedAt - state.since))}`
  }
  const span = formatYearsShort(yearsOf(epochNow - state.since))
  return state.mode === UNDER_ICE_MODE ? `Life possible for ${span}` : `Habitable for ${span}`
}

/* What follows HABITABLE WORLDS on the galaxy card: the worlds with life on their surface, which a tally never lets exceed the habitable count it sits next to ('' when there are none). */
export function lifeOnSuffix(worlds: number): string {
  return worlds > 0 ? ` · life on ${worlds}` : ''
}

/* The same count for the HUD tooltip, where it stands alone. */
export function lifeTallyLine(worlds: number): string {
  if (worlds <= 0) {
    return ''
  }
  return worlds === 1 ? 'Life on 1 world' : `Life on ${worlds} worlds`
}

/* The ice line: worlds outside the habitable zone whose life sits under the ice, so they are not part of the count above. */
export function lifeIceLine(ice: number): string {
  if (ice <= 0) {
    return ''
  }
  return ice === 1 ? 'Life under ice on 1 world' : `Life under ice on ${ice} worlds`
}

/* The line under it, only when some world has minds. */
export function lifeMindsLine(minds: number): string {
  if (minds <= 0) {
    return ''
  }
  return minds === 1 ? 'Minds on 1 world' : `Minds on ${minds} worlds`
}

/* The three lines as one tooltip. */
export function lifeTipText(worlds: number, ice: number, minds: number): string {
  return [lifeTallyLine(worlds), lowerFirst(lifeIceLine(ice)), lowerFirst(lifeMindsLine(minds))].filter((line) => line !== '').join(' · ')
}
