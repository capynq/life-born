import { ALONE_ICON, ANSWER_ICON } from '../../../ui/askCard.constants'
import { aloneTip, ASK_TEXT, LET_THEM_DECIDE } from '../../../ui/askText'
import type { AskItemView } from '../../../ui/ask.types'
import { iconUrl, type CivIcon } from '../../../ui/civIcons'
import type { KeyPicture, PeopleKeyView } from '../../../ui/people/peopleCard.types'
import { KEY_TEXT, type KeyWords } from '../../../ui/people/keyText'
import { rateLabel } from '../../../ui/rateLabel'

/* The keys of the people's card as data (LB-147): each a picture, a label of two or three words, and what it does. Every place always has one. */

const civ = (icon: CivIcon): KeyPicture => ({ url: iconUrl(icon) })

type Extra = Partial<Pick<PeopleKeyView, 'look' | 'off' | 'does' | 'tip'>>

export function keyOf(id: string, picture: KeyPicture, words: KeyWords, run: () => void, extra: Extra = {}): PeopleKeyView {
  const does = extra.does ?? words.does
  return { id, picture, label: words.label, does, tip: words.tip ?? `${words.label}: ${does}`, look: 'plain', off: false, run, ...extra }
}

export interface SightRuns {
  war: (() => void) | null
  trade: (() => void) | null
  lost: (() => void) | null
  home: (() => void) | null
  seat(): void
}

/* The first place: what is happening to them, where it can be seen; each only while it goes on. */
export function sightKey(runs: SightRuns): PeopleKeyView {
  if (runs.war !== null) {
    return keyOf('war', civ('war'), KEY_TEXT.war, runs.war)
  }
  if (runs.lost !== null) {
    return keyOf('lost', civ('falling'), KEY_TEXT.lost, runs.lost)
  }
  if (runs.trade !== null) {
    return keyOf('trade', civ('trade'), KEY_TEXT.trade, runs.trade)
  }
  return runs.home === null ? keyOf('seat', civ('home'), KEY_TEXT.seat, runs.seat) : keyOf('home', civ('home'), KEY_TEXT.home, runs.home)
}

/* The second place: whether they ask the player at their turning points. `soon`: a brink that asks is coming; one that already came through a brink is not asked again. */
export function askKey(on: boolean, soon: boolean, run: () => void): PeopleKeyView {
  const words = soon ? KEY_TEXT.askSoon : KEY_TEXT.ask
  return keyOf('ask', civ('ask'), words, run, { look: on ? 'on' : soon ? 'wanted' : 'off', does: on ? KEY_TEXT.askOn.does : words.does })
}

export type PaceState =
  | { kind: 'slowed' | 'still' | 'theirs' }
  /* `rate`: the clock after the press. */
  | { kind: 'slow' | 'run'; rate: number }

/* The third place: the clock. Slower and faster are two keys, so one never becomes the other under the pointer. */
export function paceKey(pace: PaceState, run: () => void): PeopleKeyView {
  switch (pace.kind) {
    case 'slowed':
      return keyOf('slowed', { ui: 'hourglass' }, KEY_TEXT.slowed, run, { look: 'wanted' })
    case 'still':
      return keyOf('still', { ui: 'play' }, KEY_TEXT.still, run)
    case 'theirs':
      return keyOf('slow', { ui: 'slower' }, KEY_TEXT.theirs, run)
    case 'slow':
      return keyOf('slow', { ui: 'slower' }, KEY_TEXT.slow, run, { does: rateLabel(pace.rate) })
    case 'run':
      return keyOf('run', { ui: 'faster' }, KEY_TEXT.run, run, { does: rateLabel(pace.rate) })
  }
}

function answer(item: AskItemView, option: number, icon: CivIcon, label: string, does: string, tip: string, choose: (key: string, option: number) => void): PeopleKeyView {
  return keyOf(`answer:${item.key}:${option}`, civ(icon), { label, does, tip }, () => choose(item.key, option), { off: item.over, look: item.sent === option ? 'on' : 'plain' })
}

/* A question's answers in the same three places; with three of them "let them decide" is a small key in the head. */
export function answerKeys(item: AskItemView, choose: (key: string, option: number) => void): { keys: [PeopleKeyView, PeopleKeyView, PeopleKeyView]; let: PeopleKeyView | null } {
  const alone = answer(item, -1, ALONE_ICON, LET_THEM_DECIDE, KEY_TEXT.alone.does, ASK_TEXT.letTip, choose)
  const all = item.options.map((o) => answer(item, o.option, ANSWER_ICON[item.tp]?.[o.option] ?? item.icon, o.label, o.effect, o.alone === undefined ? o.effect : `${o.effect} · ${aloneTip(o.alone)}`, choose))
  const [a = alone, b = alone, c] = all
  return { keys: [a, b, c ?? alone], let: c === undefined ? null : alone }
}
