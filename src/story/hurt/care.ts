import { douseAt } from '../fire/douse'
import type { Hands } from '../hands/hands'
import type { Deed } from '../hands/press/reach'
import { seenAt } from '../hands/bench'
import type { Cell } from '../land/here'
import type { Person } from '../village/folk/person'
import { apart } from '../village/lay/lie'
import type { Hamlet } from '../village/village'
import { CURES, FIRE, WELL } from './hurt.constants'
import type { Hurts } from './hurts'

export interface CareOf {
  hands: Hands
  homes(): readonly Hamlet[]
  folk(): readonly Person[]
  /* This one has him to tend to for so many seconds. */
  tends(who: Person, s: number): void
}

/* Who tends to him, and by which fire. */
export interface Nurse { who: Person; hearth: Cell }

/* What makes him whole on a ground: what he bears, or one who lives by a fire. Her own cabin does it as he comes in. */
export class Care {
  /* It was just done by his key, and not by her ladder; the hints take it from here. */
  done = false

  constructor(private readonly of: CareOf) {}

  private get hurts(): Hurts {
    return this.of.hands.bench.needs.hurts
  }

  /* The cloth he wears wants the same hands as his suit. */
  private get torn(): boolean {
    const { suit } = this.of.hands.gear
    return suit.wears('cloak') && suit.torn > 0
  }

  /* He bears what would do him good, and it is not a scrape that goes by itself. */
  private get cure(): boolean {
    const { item } = this.of.hands.held
    return (this.hurts.lasting || this.torn) && item !== null && CURES.has(item.kind)
  }

  /* And nothing here wants it more: no part of hers, no one who waits, no house that burns. */
  get cures(): boolean {
    const { hands } = this.of
    return this.cure && hands.fits === null && hands.bench.folk.waiting() === null && douseAt(hands, null) === null
  }

  /* The nearest fire where one is who would tend to him. */
  get fire(): Cell | null {
    const { pilot } = this.of.hands.bench
    return this.of.homes().map((k) => k.hearth).filter((k) => this.near(k) !== undefined).sort((a, b) => apart(a, pilot) - apart(b, pilot))[0] ?? null
  }

  /* One who lives by the fire he stands at. */
  get nurse(): Nurse | null {
    const { hands: { bench: { pilot } } } = this.of
    const hearth = this.hurts.any || this.torn ? this.of.homes().map((k) => k.hearth).find((k) => apart(k, pilot) < FIRE.near) : undefined
    const who = hearth && this.near(hearth)
    return hearth !== undefined && who !== undefined ? { who, hearth } : null
  }

  near(hearth: Cell): Person | undefined {
    return this.of.folk().filter((k) => !k.hidden && !k.looks.child && k.fallen === 0 && !k.swims && apart(k, hearth) < FIRE.folk).sort((a, b) => apart(a, hearth) - apart(b, hearth))[0]
  }

  /* What E does then. What he bears goes first to the one it is for. */
  readonly deed = (): Deed | null => {
    const { hands } = this.of
    const { bench: { pilot, here } } = hands
    const [x, y] = [pilot.col, seenAt(here, pilot) - WELL.up]
    if (this.cures) {
      return { x, y, run: () => {
        const { item } = hands.held
        hands.held.empty()
        if (item?.kind === 'green') {
          hands.loose.spray(pilot, 'green', 9)
        }
        this.heals()
        this.done = true
      } }
    }
    const { nurse } = this
    return nurse === null || hands.held.item !== null ? null : { x: nurse.who.col, y: seenAt(here, nurse.who) - WELL.up, run: () => {
      this.of.tends(nurse.who, FIRE.tends)
      this.heals()
      this.done = true
    } }
  }

  /* All of it is gone, and a little light says so. */
  heals(): void {
    if (!this.hurts.any && !this.torn) {
      return
    }
    this.of.hands.gear.suit.mend()
    const { hands: { bench: { pilot, here }, loose } } = this.of
    this.hurts.mend()
    loose.cheer({ x: pilot.col, y: seenAt(here, pilot) - WELL.up }, pilot.row + 1, WELL.n, WELL.wide, WELL.ink)
  }
}
