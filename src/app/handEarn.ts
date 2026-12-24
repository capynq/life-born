import type { PinKey } from '../ui/feedTypes'

/* Sparks, the hand's budget, earned on the page once per distinct key (powers design 1, "Costs and budget", and 5, "PageState.hand"): each Story first about life and civilisations `first:<pin>` (+1, see PAYING_FIRSTS); on a saved world its first life `life:<sysId>.<slot>` (+1) and its minds `minds:<sysId>.<slot>` (+2); each turning point of a saved civ `tp:<civ>.<tp>` (+1). Saving by itself earns nothing, and a key once earned stays earned after the world is unsaved, reset or destroyed. The weights are the design's H1 to H3. */
export const SPARKS = { first: 1, life: 1, minds: 2, tp: 1 } as const

/* The Story firsts that pay a spark (owner, 2026-11-27); every other first pays nothing and is not kept. */
export const PAYING_FIRSTS: readonly PinKey[] = ['habitableWorld', 'firstLife', 'firstMinds', 'firstStarfarers', 'firstContact', 'firstMegastructure', 'galaxyUnited', 'firstCivLost']

const PAYS_FIRST = new Set<string>(PAYING_FIRSTS)

const FIRST_PREFIX = 'first:'

type EarnKind = keyof typeof SPARKS

const MINDS_RUNG = 7

/* A hand command still in the sim's queue (its seq, cost, power key and world), saved so a reload keeps its cost off the budget until it lands. */
export interface HandPending {
  seq: number
  cost: number
  key: string
  target: string
}

export interface HandPageState {
  earned: string[]
  pending?: HandPending
}

export function sparksOf(key: string): number {
  const kind = key.slice(0, key.indexOf(':')) as EarnKind
  return SPARKS[kind] ?? 0
}

export class HandEarn {
  private readonly keys = new Set<string>()
  private total = 0

  /* `restored` is the save's `page.hand`, absent in a new universe. */
  constructor(restored: HandPageState | undefined) {
    for (const key of restored?.earned ?? []) {
      this.add(key)
    }
  }

  get sparks(): number {
    return this.total
  }

  get earned(): readonly string[] {
    return [...this.keys]
  }

  has(key: string): boolean {
    return this.keys.has(key)
  }

  /* `page.hand`: absent while nothing is earned. */
  exportState(): HandPageState | undefined {
    return this.keys.size === 0 ? undefined : { earned: [...this.keys] }
  }

  /* Each pinned Story first, by its pin. */
  noteFirsts(pins: Iterable<PinKey>): void {
    for (const pin of pins) {
      if (PAYS_FIRST.has(pin)) {
        this.add(`${FIRST_PREFIX}${pin}`)
      }
    }
  }

  /* A rise of life on a world: it earns only while that world is saved, at its first life (the rise to microbes) and at its minds. */
  noteRise(sysId: number, slot: number, rung: number, saved: boolean): void {
    if (!saved) {
      return
    }
    if (rung === 1) {
      this.add(`life:${sysId}.${slot}`)
    }
    if (rung >= MINDS_RUNG) {
      this.add(`minds:${sysId}.${slot}`)
    }
  }

  /* A turning point of a civ the player watches through a saved world. */
  noteTurn(civ: number, tp: number, watched: boolean): void {
    if (watched) {
      this.add(`tp:${civ}.${tp}`)
    }
  }

  private add(key: string): void {
    if (!this.keys.has(key)) {
      this.keys.add(key)
      this.total += sparksOf(key)
    }
  }
}
