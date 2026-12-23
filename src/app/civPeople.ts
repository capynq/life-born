import { NOD_TEXT } from '../ui/nodText'
import type { CivTabView } from '../ui/civTab'
import type { FrameData } from '../worker/protocol'
import type { CivBook } from './civBook'
import { civTabView, type CivPlace } from './civCard'
import type { CivChronicle } from './civChronicle'
import type { CivFaces } from './civFaces'
import type { CivLayer } from './civLayer'
import type { CivPresence } from './civRosterUi'

export interface CivPeopleDeps {
  seed: number
  layer: CivLayer
  book: CivBook
  chronicle: CivChronicle
  presence: CivPresence
  faces: CivFaces
  /* The civ watched now, -1 for none. */
  watched(): number
}

/* What a card shows of a people (LB-124 card, LB-135): of the place selected, of a people that asks, of the one watched. */
export class CivPeople {
  private readonly held = new Map<number, { key: string; view: CivTabView }>()

  constructor(private readonly d: CivPeopleDeps) {}

  /* Everything a view hangs on besides its place. `at` is the tick's wall time in ms. */
  keyOf(frame: FrameData, at: number): string {
    const { book, presence, chronicle, layer } = this.d
    return `${book.rev}|${presence.roster.version}|${chronicle.rev}|${Math.floor(at / 1000)}|${this.d.watched()}|${layer.hues.size}|${layer.hues.changes}|${frame.speed === 0}`
  }

  /* A people wherever it lives, living or gone; rebuilt only when its key changes. */
  of(civ: number, frame: FrameData, at: number): CivTabView {
    const key = this.keyOf(frame, at)
    const held = this.held.get(civ)
    if (held?.key === key) {
      return held.view
    }
    for (const [other, one] of this.held) {
      if (one.key !== key) {
        this.held.delete(other)
      }
    }
    const view = this.at({ civ, role: 'seat', share: 1 }, frame, at)
    this.held.set(civ, { key, view })
    return view
  }

  at(place: CivPlace, frame: FrameData, at: number): CivTabView {
    const { seed, book, chronicle, presence, layer, faces } = this.d
    const { roster } = presence
    const view = civTabView(
      {
        seed,
        book,
        chronicle,
        worldYear: frame.worldYear,
        statusOf: (civ, info) => roster.statusOf(civ, info, at / 1000),
        historyOf: (civ) => roster.historyOf(civ),
        hueOf: (civ, ended) => presence.hueOf(civ, ended),
        emblemOf: (civ, ended, large) => presence.emblemOf(civ, ended, large),
        stageIconOf: (civ, stage) => presence.stageIcon(civ, stage),
      },
      place,
    )
    const nod = layer.nods?.nodOf(view.civ) ?? null
    view.face = faces.lookOf(view.civ, view.ended)
    view.paused = frame.speed === 0
    view.motto = nod === null ? '' : NOD_TEXT[nod].line
    view.watching = view.civ === this.d.watched()
    return view
  }
}
