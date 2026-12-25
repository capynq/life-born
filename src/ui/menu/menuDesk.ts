import type { GameMode, KeptState, KeptUniverse, MenuChoice } from '../../save/boot'
import type { CardSpot, KeptKind, MenuQuestion, MenuSpot } from './menu.types'
import { keptAt, stepOver, toolSpot, type MenuKey } from './menuSpots'

const canBeRead = (kind: KeptKind | null): boolean => kind === 'ready' || kind === 'refused'

/* What the start menu knows and answers: no picture and no element of it. */
export class MenuDesk {
  spot: MenuSpot
  choice: MenuChoice | null = null
  /* Where the choice was made: that card's picture becomes the opening. */
  chosenAt: CardSpot | null = null
  /* While it stands, only its two answers are heard. */
  question: MenuQuestion | null = null
  /* A kept universe that was pressed: it opens as soon as it has been read anew. */
  wanted: number | null = null
  readonly states: (KeptKind | null)[]
  /* The save a new universe would push out, by its place; -1 while there is room. */
  readonly oldest: number
  private asker: MenuSpot = 'explore'
  private moved = false

  /* `keep`: how many universes a browser keeps. `open`: the modes that can be played. */
  constructor(private readonly kept: readonly Pick<KeptUniverse, 'entry'>[], keep: number, private readonly open: readonly GameMode[]) {
    this.states = kept.map(() => null)
    this.oldest = kept.length < keep ? -1 : kept.reduce((old, { entry }, k) => (entry.savedAt < kept[old].entry.savedAt ? k : old), 0)
    this.spot = kept.length > 0 ? 0 : 'explore'
  }

  isOpen(mode: GameMode): boolean {
    return this.open.includes(mode)
  }

  point(spot: MenuSpot): void {
    if (this.hears(spot) && spot !== this.spot) {
      this.spot = spot
      this.moved = true
    }
  }

  learn(place: number, kind: KeptKind): void {
    this.states[place] = kind
    const at = keptAt(this.spot)
    if (kind === 'ready' || at?.place !== place || this.choice !== null) {
      return
    }
    if (!this.moved) {
      this.spot = 'explore'
    } else if (!canBeRead(kind)) {
      this.spot = place
    }
  }

  /* What a pressed universe turned out to be. It opens if it is still the one wanted. */
  opened(place: number, state: KeptState): void {
    const wanted = this.wanted === place
    if (wanted) {
      this.wanted = null
      this.moved = true
    }
    this.learn(place, state.kind)
    if (wanted && state.kind === 'ready' && this.choice === null) {
      this.choose({ kind: 'continue', mode: state.record.mode, record: state.record }, place)
    }
  }

  press(spot: MenuSpot): void {
    if (!this.hears(spot)) {
      return
    }
    this.wanted = null
    const at = keptAt(spot)
    if (at !== null) {
      this.pressKept(at.place, at.tool)
    } else if (spot === 'back') {
      this.escape()
    } else if (spot === 'begin') {
      this.beginInPlace()
    } else if (spot === 'story' || spot === 'explore') {
      this.beginNew(spot)
    }
  }

  /* Esc takes back the question; there is nothing behind the menu itself. */
  escape(): void {
    if (this.question !== null && this.choice === null) {
      this.question = null
      this.spot = this.asker
    }
  }

  /* `from`: where Back leads. */
  ask(question: MenuQuestion, from: MenuSpot): void {
    this.question = question
    this.asker = from
    this.spot = 'back'
  }

  step(key: MenuKey): void {
    const at = keptAt(this.spot)
    if (this.question !== null) {
      this.point(stepOver([['back', 'begin']], this.spot, key))
    } else if (at !== null && (at.tool !== null || (key === 'ArrowDown' && canBeRead(this.states[at.place])))) {
      this.point(stepOver([[at.place], [toolSpot('out', at.place), toolSpot('again', at.place)]], this.spot, key))
    } else {
      const rows: MenuSpot[][] = [['file'], ['story', 'explore'], this.kept.map((_, k) => k)]
      this.point(stepOver(rows.filter((row) => row.length > 0), this.spot, key))
    }
  }

  private hears(spot: MenuSpot): boolean {
    return this.choice === null && (this.question !== null) === (spot === 'back' || spot === 'begin')
  }

  private pressKept(place: number, tool: 'out' | 'again' | null): void {
    const { mode } = this.kept[place].entry
    if (tool === null) {
      this.wanted = this.states[place] === null || this.states[place] === 'ready' ? place : null
    } else if (tool === 'again' && canBeRead(this.states[place]) && this.isOpen(mode)) {
      this.ask({ kind: 'again', mode, place }, toolSpot('again', place))
    }
  }

  private beginNew(mode: GameMode): void {
    if (!this.isOpen(mode)) {
      return
    }
    if (this.oldest >= 0) {
      this.ask({ kind: 'room', mode, place: this.oldest }, mode)
    } else {
      this.choose({ kind: 'new', mode }, mode)
    }
  }

  private beginInPlace(): void {
    if (this.question !== null) {
      const { kind, mode, place } = this.question
      const { entry } = this.kept[place]
      this.choose({ kind: 'new', mode, replaces: entry.key, ...(kind === 'again' ? { again: entry } : {}) }, mode)
    }
  }

  private choose(choice: MenuChoice, at: CardSpot): void {
    this.choice = choice
    this.chosenAt = at
  }
}
