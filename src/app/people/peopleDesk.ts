import type { FocusTarget } from '../../ui/feedTypes'
import { PeopleCard } from '../../ui/people/peopleCard'
import { PeopleMore } from '../../ui/people/peopleMore'
import type { FrameData } from '../../worker/protocol'
import type { PeopleDeskDeps, Subject } from './peopleDesk.types'
import { PeopleView } from './view/peopleView'

/* Which people the card shows, and what it says and offers (LB-147). A people that ends on the card stays there until the player closes it or selects something else, and so does one the card itself flew away from. */
export class PeopleDesk {
  readonly card: PeopleCard
  private readonly more: PeopleMore
  private readonly view: PeopleView
  private shown = -1
  private kept = -1
  private question = false
  /* The player went on to something else since the last look. */
  private left = false
  private placeAt = ''
  /* The place whose own card the player opened over its people. */
  private bodyAt = ''
  private facing = -1
  private newest = { civ: -1, seq: -1 }

  constructor(private readonly d: PeopleDeskDeps) {
    this.card = new PeopleCard(d.ui, d.tips, {
      frame: () => this.reframe(),
      back: (anchor) => d.back.toggle(this.shown, anchor),
      more: () => this.more.toggle(),
      eye: () => this.eye(),
      close: () => this.close(),
      ask: (key) => {
        this.letGo()
        d.asks.pick(key)
        d.asks.tick(d.latest())
        this.tick(d.latest())
      },
      turned: () => this.moved(),
    })
    this.more = new PeopleMore(d.ui, d.tips, {
      pickCiv: (civ) => this.leaveFor(() => d.pick(civ)),
      body: () => {
        this.bodyAt = d.side.place
        d.side.turnTo('main')
        this.tick(d.latest())
      },
      turned: (open) => {
        this.card.setMore(open, 'people-more')
        this.tick(d.latest())
        this.moved()
      },
    })
    this.view = new PeopleView(d, { flyTo: (civ, target) => this.flyTo(civ, target), leaveFor: (go) => this.leaveFor(go), lookBack: (civ) => d.back.toggle(civ, this.card.keyAt(1)), changed: () => this.tick(d.latest()) })
    this.card.setMore(false, 'people-more')
    d.side.onTurn = () => this.tick(d.latest())
  }

  /* The people on the card, -1 for none. */
  get civ(): number {
    return this.card.isOpen ? this.shown : -1
  }

  /* A people that ended stands on the card: nothing of theirs is selected or watched any more, so Esc closes the card itself. */
  get endedStands(): boolean {
    return this.card.isOpen && this.kept >= 0 && !this.d.book.civs.has(this.kept)
  }

  /* The player reads something of theirs in a window over the card. */
  private get reading(): boolean {
    return this.card.isOpen && this.shown >= 0 && (this.d.back.isOpen || this.more.isOpen)
  }

  /* A question stands on the card. */
  get asked(): boolean {
    return this.card.isOpen && this.question
  }

  /* W or the rail turned watching on or off: a people that is still selected stays on the card, with what is open over it. */
  watchTurned(): void {
    const { mode, book } = this.d
    if ((mode.active && mode.watched !== this.shown) || !book.civs.has(this.shown)) {
      this.letGo()
    }
    this.kept = -1
    this.bodyAt = ''
    this.d.own.mark()
    this.tick(this.d.latest())
  }

  /* An ended people on the card is not taken back by the next look (keep). */
  private letGo(): void {
    this.kept = -1
    this.shown = -1
  }

  /* The eye or Esc: only the view and the clock are let go; a people on the card stays there. */
  stopWatching(): void {
    const { mode, own } = this.d
    if (mode.watched === this.shown) {
      this.kept = this.shown
    }
    mode.stop()
    own.mark()
    this.tick(this.d.latest())
  }

  /* Esc has nothing left to leave: a people kept on the card beside the selection goes with it. */
  deselected(): void {
    if (this.kept >= 0) {
      this.letGo()
      this.d.own.mark()
      this.tick(this.d.latest())
    }
  }

  close(): void {
    const { mode, own } = this.d
    mode.stop()
    this.letGo()
    this.d.clearSelection()
    own.mark()
    this.tick(this.d.latest())
  }

  /* Early every tick, before watch mode takes the clock: a danger of the people on the card. */
  step(busy: boolean): void {
    const { book, danger } = this.d
    const civ = busy ? -1 : this.civ
    danger.step(civ, civ >= 0 && !book.civs.has(civ))
  }

  tick(frame: FrameData | null): void {
    const { d } = this
    if (frame === null) {
      return
    }
    const ask = d.asks.view
    this.view.observe()
    this.keep()
    const subject = this.subject(ask?.civ ?? -1)
    if (subject === null) {
      this.leave()
      return
    }
    const { civ } = subject
    if (civ !== this.shown) {
      d.back.close()
      this.shown = civ
      this.view.turnTo()
    }
    this.question = subject.asked
    const people = d.peopleOf(civ, frame)
    const { root } = this.card
    root.dataset.civ = String(civ)
    this.card.show(this.view.viewOf(subject, people, frame))
    this.more.show(people, d.side.isOpen ? d.side.body : null)
    d.back.tick(civ)
    this.hearNew(civ)
  }

  private leave(): void {
    this.shown = -1
    this.question = false
    this.more.hide()
    this.d.back.close()
    this.card.hide()
  }

  /* A people that ended on the card is kept; something else the player selected lets it go. */
  private keep(): void {
    const { book, own } = this.d
    const chosen = own.changedByPlayer()
    this.left = chosen
    if (chosen) {
      this.d.danger.chosen()
    }
    if (chosen || (this.kept >= 0 && !book.civs.has(this.kept) && !book.epitaphs.has(this.kept))) {
      this.kept = -1
    }
    if (!chosen && this.card.isOpen && this.shown >= 0 && this.kept < 0 && !book.civs.has(this.shown) && book.epitaphs.has(this.shown)) {
      this.kept = this.shown
      own.mark()
    }
  }

  /* What the player reads keeps its people on the card. */
  private get stays(): boolean {
    const { book } = this.d
    return this.reading && !this.left && this.bodyAt === '' && (book.civs.has(this.shown) || book.epitaphs.has(this.shown))
  }

  private subject(asking: number): Subject | null {
    const { side, mode, book, asks, renaming } = this.d
    const facing = side.civ
    if (facing !== this.facing) {
      this.facing = facing
      asks.turnTo(facing)
    }
    /* The card of what is selected can come a tick after the selection. */
    this.left ||= side.place !== '' && side.place !== this.placeAt && this.kept < 0 && !mode.active
    this.placeAt = side.place
    const keptEnded = this.kept >= 0 && !book.civs.has(this.kept)
    const stays = this.stays
    if (asking >= 0 && !keptEnded && !(stays && asking !== this.shown) && !(renaming() && !this.card.isOpen)) {
      return { civ: asking, asked: true }
    }
    if (stays) {
      return { civ: this.shown, asked: false }
    }
    if (this.bodyAt !== '' && (side.open || side.place !== this.bodyAt)) {
      this.bodyAt = ''
    }
    if (this.bodyAt !== '' || renaming()) {
      return null
    }
    const civ = this.kept >= 0 ? this.kept : mode.active ? mode.watched : side.open ? side.civ : -1
    return civ < 0 || (!book.civs.has(civ) && !book.epitaphs.has(civ)) ? null : { civ, asked: false }
  }

  /* The player goes on to another people: what the card kept is let go. */
  private leaveFor(go: () => void): void {
    this.letGo()
    this.bodyAt = ''
    go()
    this.d.danger.chosen()
    this.d.own.mark()
  }

  /* A flight to a star of theirs keeps them on the card, whatever stands there. */
  flyTo(civ: number, target: FocusTarget): void {
    const { mode, own } = this.d
    this.kept = civ
    if (mode.watched === civ) {
      mode.goTo(target)
    } else {
      this.d.focus(target)
    }
    own.mark()
  }

  private reframe(): void {
    const { mode, book } = this.d
    if (mode.watched === this.shown) {
      mode.reframe()
    } else if (book.civs.has(this.shown)) {
      this.d.pick(this.shown)
      this.d.own.mark()
    }
  }

  private eye(): void {
    const { mode, own } = this.d
    const civ = this.shown
    if (mode.watched === civ) {
      this.stopWatching()
      return
    }
    this.d.danger.handOver(civ)
    mode.start(civ)
    own.mark()
    this.tick(this.d.latest())
  }

  /* Something new in their life on the card: the clock may show it. */
  private hearNew(civ: number): void {
    const seq = this.d.timeline.entriesOf(civ).at(-1)?.seq ?? -1
    if (this.newest.civ === civ && seq > this.newest.seq) {
      this.d.mode.noteShown(this.d.now())
    }
    this.newest = { civ, seq }
  }

  private moved(): void {
    this.d.spot.measure()
  }
}
