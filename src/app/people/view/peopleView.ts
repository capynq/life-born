import { CIV_FLAG } from '../../../features/civs/frame'
import { STAGE, TP } from '../../../systems/civ/config'
import { iconUrl } from '../../../ui/civIcons'
import type { CivTabView } from '../../../ui/civTab'
import type { FocusTarget } from '../../../ui/feedTypes'
import type { PeopleCardView, PeopleKeyView } from '../../../ui/people/peopleCard.types'
import { heirWords, joinedWords, KEY_TEXT } from '../../../ui/people/keyText'
import { ENDURED_WHY, nearWhy, PEOPLE_STATE, warWhy, type PeopleStateId } from '../../../ui/people/peopleText'
import { formatYears } from '../../../ui/timeScale'
import type { FrameData } from '../../../worker/protocol'
import { CameThrough } from './cameThrough'
import type { CivInfo } from '../../civBook'
import { starCountOf } from '../../civTimeline'
import type { PeopleDeskDeps, Subject } from '../peopleDesk.types'
import { endOf, heirIdsOf, livesOnIn } from './peopleEnd'
import { answerKeys, askKey, keyOf, paceKey, sightKey } from './peopleKeys'
import { foeOf, stateOf, SteadyState } from './peopleState'
import { ASK_WISH_MS } from './peopleState.constants'
import { StarTide } from './starTide'

/* What its keys make the desk do. */
export interface PeopleTurns {
  flyTo(civ: number, target: FocusTarget): void
  leaveFor(go: () => void): void
  lookBack(civ: number): void
  changed(): void
}

/* What the people's card says and offers for the people the desk chose (LB-147): its state and reason, the stars won or lost, and the three keys. */
export class PeopleView {
  private readonly steady = new SteadyState()
  private readonly through = new CameThrough()
  private readonly tide = new StarTide()
  /* The people they fight, by name; kept while the state stands. */
  private foe = ''
  private wish: { civ: number; on: boolean; until: number } | null = null

  constructor(
    private readonly d: PeopleDeskDeps,
    private readonly turns: PeopleTurns,
  ) {}

  /* Every look, whoever is on the card: a brink passed is heard for all. */
  observe(): void {
    this.through.observe(this.d.book, this.d.now())
  }

  /* Another people came on the card. */
  turnTo(): void {
    this.foe = ''
  }

  /* The whole card for this look. */
  viewOf(subject: Subject, people: CivTabView, frame: FrameData): PeopleCardView {
    const { d } = this
    const { civ } = subject
    const count = starCountOf(d.timeline.starsOf(civ))
    const delta = this.tide.of(civ, count, d.now())
    const base = { people, stars: count === null ? null : { stars: count.stars, delta }, watching: d.mode.watched === civ }
    const ask = d.asks.view
    if (subject.asked && ask !== null) {
      const { item } = ask
      const first = item.sent === null && !item.over ? item.question : item.said
      return { ...base, ...answerKeys(item, (key, option) => d.asks.choose(key, option)), mood: item.tp === TP.brink ? 'danger' : 'calm', title: item.title, why: first, icon: iconUrl(item.icon), others: ask.others, ask }
    }
    const others = d.asks.waiting(frame.worldYear)
    const info = d.book.civs.get(civ)
    if (info === undefined) {
      const end = endOf(d.book, civ, d.nameOf)
      const shown = end?.mood === 'joined' ? this.alive(people, livesOnIn(d.book, civ), frame) : people
      return { ...base, people: shown, stars: null, mood: end?.mood ?? 'ended', title: end?.title ?? '', why: end?.why ?? '', icon: iconUrl(end?.icon ?? 'ended'), keys: this.endKeys(civ, frame), others, ask: null, let: null }
    }
    const state = this.steady.pick(civ, stateOf(info, { worldWar: d.worldWar(civ), losing: delta < 0, through: this.through.fresh(civ, d.now()) }), d.now())
    const words = PEOPLE_STATE[state]
    return { ...base, mood: words.mood, title: words.title, why: this.whyOf(info, state), icon: iconUrl(words.icon), keys: this.liveKeys(info, state, delta < 0, frame), others, ask: null, let: null }
  }

  /* The line under the state: the time left of a near end, whom they fight, and of a calm people that no brink will spare again, just that, unless something goes on that asks for its own reason. */
  private whyOf(info: CivInfo, state: PeopleStateId): string {
    const { mood, why } = PEOPLE_STATE[state]
    if (state === 'near') {
      const years = this.steady.within(info.endIn, this.d.now())
      return years === 0 ? why : nearWhy(formatYears(years))
    }
    if (state === 'war') {
      const foe = foeOf(info)
      this.foe = foe < 0 ? this.foe : this.d.nameOf(foe)
      return this.foe === '' ? why : warWhy(this.foe)
    }
    return mood === 'calm' && state !== 'losing' && state !== 'recover' && (info.flags & CIV_FLAG.endured) !== 0 ? ENDURED_WHY : why
  }

  private liveKeys(info: CivInfo, state: PeopleStateId, losing: boolean, frame: FrameData): PeopleCardView['keys'] {
    const { d } = this
    const fly = (sys: number): (() => void) | null => {
      const target = sys < 0 ? null : d.sights.targetOf(sys, frame)
      return target === null ? null : () => this.turns.flyTo(info.id, target)
    }
    const sight = sightKey({
      war: state === 'war' ? fly(d.sights.frontOf(info.id, foeOf(info))) : null,
      lost: losing ? fly(d.sights.lastLost(info.id)) : null,
      trade: state === 'trade' ? fly(d.sights.busiestLane(info.id)) : null,
      home: info.stage === STAGE.starfaring ? fly(info.homeSys) : null,
      seat: () => {
        d.pick(info.id)
        d.own.mark()
      },
    })
    const on = this.asksMe(info)
    const pace = d.pace.of(info)
    return [sight, askKey(on, state === 'dusk' && info.endIn < 0, () => this.setAsk(info.id, !on)), paceKey(pace.state, pace.press)]
  }

  /* A people that joined another keeps its living picture, in the colour of the people it lives on in. */
  private alive(people: CivTabView, host: number, frame: FrameData): CivTabView {
    const into = this.d.peopleOf(host, frame)
    const { face } = people
    return { ...people, ended: false, hue: into.hue, face: face == null || into.face == null ? face : { ...face, gone: false, hue: into.face.hue } }
  }

  private endKeys(civ: number, frame: FrameData): PeopleCardView['keys'] {
    const { d } = this
    const { book } = d
    const host = livesOnIn(book, civ)
    const heir = host >= 0 ? host : heirIdsOf(book, civ)[0]
    const home = d.sights.targetOf(book.epitaphs.get(civ)?.homeSys ?? -1, frame)
    const next = [...book.civs.values()].filter((one) => one.id !== heir).sort((a, b) => b.lights - a.lights || a.id - b.id)[0]?.id ?? heir
    const first: PeopleKeyView = heir !== undefined
      ? keyOf(`heir:${heir}`, { shield: d.emblemOf(heir) }, (host >= 0 ? joinedWords : heirWords)(d.nameOf(heir)), () => this.turns.leaveFor(() => {
          d.danger.handOver(heir)
          d.mode.start(heir)
        }))
      : home === null
        ? keyOf('noStar', { url: iconUrl('rising') }, KEY_TEXT.noStar, () => {}, { off: true })
        : d.ruins(civ)
          ? keyOf('ruins', { url: iconUrl('ended') }, KEY_TEXT.ruins, () => this.turns.flyTo(civ, home))
          : keyOf('began', { url: iconUrl('rising') }, KEY_TEXT.began, () => this.turns.flyTo(civ, home))
    const last = next === undefined
      ? keyOf('overview', { ui: 'zoomOut' }, KEY_TEXT.noNext, () => this.turns.leaveFor(() => d.overview()))
      : keyOf(`next:${next}`, { shield: d.emblemOf(next) }, KEY_TEXT.next, () => this.turns.leaveFor(() => d.pick(next)))
    return [first, keyOf('back', { ui: 'hourglass' }, KEY_TEXT.back, () => this.turns.lookBack(civ)), last]
  }

  /* The switch turns at once; the sim's own flag comes a frame later. */
  private asksMe(info: CivInfo): boolean {
    const flag = (info.flags & CIV_FLAG.mayAsk) !== 0
    const { wish } = this
    if (wish === null || wish.civ !== info.id) {
      return flag
    }
    if (wish.on === flag || this.d.now() >= wish.until) {
      this.wish = null
      return flag
    }
    return wish.on
  }

  private setAsk(civ: number, on: boolean): void {
    this.wish = { civ, on, until: this.d.now() + ASK_WISH_MS }
    this.d.mayAsk(civ, on)
    this.turns.changed()
  }
}
