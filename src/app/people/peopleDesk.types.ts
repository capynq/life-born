import type { CivTabView } from '../../ui/civTab'
import type { FocusTarget } from '../../ui/feedTypes'
import type { PeopleSide } from '../../ui/people/peopleSide'
import type { TipLayer } from '../../ui/tooltip'
import type { FrameData } from '../../worker/protocol'
import type { AskDesk } from '../askDesk'
import type { CivBook } from '../civBook'
import type { CivTimeline } from '../civTimeline'
import type { DangerPace } from './pace/dangerPace'
import type { OwnSelection } from './ownSelection'
import type { PeopleBack } from './story/peopleBack'
import type { PeoplePace } from './pace/peoplePace'
import type { PeopleSights } from './peopleSights'
import type { WatchMode } from '../watchMode'

/* What the people's card and its desk are given by the page (peopleWiring.ts). */
export interface PeopleDeskDeps {
  ui: HTMLElement
  tips: TipLayer
  book: CivBook
  timeline: CivTimeline
  side: PeopleSide
  spot: { measure(): void }
  mode: WatchMode
  danger: DangerPace
  pace: PeoplePace
  asks: AskDesk
  sights: PeopleSights
  back: PeopleBack
  own: OwnSelection
  latest(): FrameData | null
  peopleOf(civ: number, frame: FrameData): CivTabView
  /* The countries of their home world are at war. */
  worldWar(civ: number): boolean
  /* Something still stands of the towns of an ended people. */
  ruins(civ: number): boolean
  nameOf(civ: number): string
  emblemOf(civ: number): string
  mayAsk(civ: number, on: boolean): void
  /* Flies to a people's own place and opens the card on it. */
  pick(civ: number): void
  focus(target: FocusTarget): void
  clearSelection(): void
  /* The whole universe in view. */
  overview(): void
  renaming(): boolean
  now(): number
}

export type Subject = { civ: number; asked: boolean }
