import { cardIconUrl } from './cardIcons'
import { CARD_TEXT, FACT_TIP, holeCapTip, starMass } from './cardText'
import type { CardLines, GalaxyCardLines, MoonCardLines, PlanetCardLines } from './describe'
import { capitalise } from './sentence'
import type { PairFactsText } from './describeKind'
import type { FactChip } from './factChips'
import type { MoreRow } from './morePanel'
import { SMBH } from '../config'
import { ASIDE, PAIR_LETTERS, STORY_LINES } from './cardFacts.constants'

/* What the low card shows of a body (LB-135): the word beside its name, up to a few lines of story, its short facts, and the rest, which the panel behind "more" lists. Every line the page writes about a body is in one of the four. */
export interface CardFacts {
  word: string
  story: string[]
  chips: FactChip[]
  more: MoreRow[]
}

const HOLE_CAP_TIP = holeCapTip(Math.round(SMBH.share * 100))

/* "Mass 0.54 Earth" as a quiet label and its value, without what follows a dot; the whole line, with any longer explanation, is the tip. */
export function chipOf(line: string, tip?: string): FactChip {
  const cut = line.indexOf(' ')
  return { label: line.slice(0, cut), text: line.slice(cut).replace(ASIDE, (aside, at: number) => (at === 0 ? '' : aside)).trimStart().split(ASIDE)[0], tip: tip === undefined || tip === '' ? line : `${line}. ${tip}` }
}

function given(lines: readonly (string | undefined)[]): string[] {
  return lines.filter((line): line is string => line !== undefined && line !== '')
}

/* Rows of the panel, each with what it means where the line alone does not say it. */
function rowsOf(lines: readonly (string | undefined | [string | undefined, string])[]): MoreRow[] {
  return lines.flatMap((line) => {
    const [text, tip] = typeof line === 'object' ? line : [line, '']
    return text === undefined || text === '' ? [] : [{ text, tip }]
  })
}

function chipsOf(lines: readonly (string | FactChip | undefined)[]): FactChip[] {
  return lines.flatMap((line) => (line === undefined || line === '' ? [] : [typeof line === 'string' ? chipOf(line) : line]))
}

function leftChip(life: string | undefined): FactChip | undefined {
  return life === undefined ? undefined : { label: CARD_TEXT.left, text: life.replace(/^About /, '').replace(/ left(?= ·|$)/, ''), tip: life }
}

/* A pair as a whole (LB-137): both masses and how the two go round; what is one star's own is on that star's card. */
function pairFacts(lines: CardLines, two: PairFactsText, summary: string | undefined): CardFacts {
  const [a, b] = PAIR_LETTERS.map((letter, k) => ({ ...starMass(letter), text: two.masses[k] }))
  return {
    word: lines.kind ?? '',
    story: [...two.story].slice(0, STORY_LINES),
    chips: chipsOf([a, b, lines.age, { label: CARD_TEXT.apart, text: two.apart, tip: two.line }, { label: CARD_TEXT.turn, text: two.turn, tip: two.line }, lines.metals === undefined ? undefined : chipOf(lines.metals, lines.metalsTip)]),
    more: rowsOf([two.line, lines.pair, lines.mass, lines.stage, ...given([lines.metals]).filter((line) => line.includes(ASIDE)), lines.barren, ...(lines.notes ?? []), summary]),
  }
}

/* A star's swarm takes the room of its story, which then heads the panel: a third column beside the numbers and the swarm is a few letters wide. */
export function besideSwarm(facts: CardFacts): CardFacts {
  return { ...facts, story: [], more: [...rowsOf(facts.story), ...facts.more] }
}

export function starFacts(lines: CardLines, ended: boolean, summary: string | undefined): CardFacts {
  if (lines.two !== undefined) {
    return pairFacts(lines, lines.two, summary)
  }
  const story = given([lines.feed, lines.remnant])
  const notes = given([lines.barren, ...(lines.notes ?? [])])
  const [stage, held] = (lines.stage ?? '').split(' for ')
  const stageChip = lines.stage === undefined || !lines.stage.startsWith('Stage ') ? undefined : held === undefined ? chipOf(stage) : { label: CARD_TEXT.held, text: held, tip: lines.stage }
  /* One star of a pair: its metals are both stars', so they stand behind "more". */
  const own = lines.heat !== undefined
  const loose = stageChip === undefined ? lines.stage : undefined
  return {
    word: lines.kind ?? '',
    story: given([loose, ...story]).slice(0, STORY_LINES),
    chips: chipsOf([lines.mass, stageChip, lines.age, ended ? undefined : leftChip(lines.life), own ? lines.heat : lines.metals === undefined ? undefined : chipOf(lines.metals, lines.metalsTip), lines.spin]),
    more: rowsOf([lines.pair, ...(own ? [[lines.metals, lines.metalsTip ?? ''] as [string | undefined, string]] : []), ...given([loose, ...story]).slice(STORY_LINES), ...given([lines.mass, own ? undefined : lines.metals, lines.spin]).filter((line) => line.includes(ASIDE)), ...notes, summary]),
  }
}

export function planetFacts(lines: PlanetCardLines): CardFacts {
  return {
    word: lines.cls,
    story: given([lines.life, lines.life === undefined || lines.life === '' ? (lines.mark?.story ?? lines.zone) : undefined]),
    chips: chipsOf([lines.mass, lines.mark?.chip ?? lines.radius, chipOf(lines.year, FACT_TIP.year)]),
    more: rowsOf([lines.cls, lines.impact, lines.mark?.chip?.tip, lines.mark?.note, lines.zone, lines.life, lines.lifeStep, lines.lifeSpan, lines.host, lines.mass, lines.radius, [lines.orbit, FACT_TIP.orbit], [lines.year, FACT_TIP.year], lines.temp, lines.moons]),
  }
}

export function moonFacts(lines: MoonCardLines): CardFacts {
  return { word: capitalise(lines.type.replace(/^Type /, '')), story: [], chips: chipsOf([lines.parent, lines.size, lines.period]), more: [] }
}

export function galaxyFacts(lines: GalaxyCardLines): CardFacts {
  const tally = lines.tally
  const counts: (FactChip | undefined)[] = tally === undefined ? [] : [
    { icon: cardIconUrl('star'), label: '', text: tally.stars, tip: lines.stars },
    { icon: cardIconUrl('world'), label: '', text: tally.habitable, tip: lines.habitable },
    lines.ice === undefined ? undefined : { icon: cardIconUrl('ice'), label: '', text: tally.ice, tip: lines.ice },
    lines.minds === undefined ? undefined : { icon: cardIconUrl('minds'), label: '', text: tally.minds, tip: lines.minds },
  ]
  return {
    word: capitalise(lines.type.replace(/^Type /, '')),
    story: [],
    chips: chipsOf(counts),
    more: rowsOf([lines.members, lines.stars, [lines.mass, FACT_TIP.mass], lines.dark, [lines.hole, HOLE_CAP_TIP], lines.planets, lines.habitable, lines.ice, lines.minds, lines.age, [lines.halo, FACT_TIP.halo]]),
  }
}
