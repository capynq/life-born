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

export interface SeedWorld {
  sysId: number
  slot: number
  rung: number
}

export interface SeedCiv {
  id: number
  tps: readonly number[]
}

export function sparksOf(key: string): number {
  const kind = key.slice(0, key.indexOf(':')) as EarnKind
  return SPARKS[kind] ?? 0
}

export class HandEarn {
  private readonly keys = new Set<string>()
  private total = 0
  private seedOwed: boolean

  /* `restored` is the save's `page.hand`; a resumed save without one (written before the hand, or with nothing earned) is seeded once from what it already holds. */
  constructor(restored: HandPageState | undefined, resumed: boolean) {
    for (const key of restored?.earned ?? []) {
      if (!key.startsWith(FIRST_PREFIX) || PAYS_FIRST.has(key.slice(FIRST_PREFIX.length))) {
        this.add(key)
      }
    }
    this.seedOwed = resumed && (restored === undefined || restored.earned.length === 0)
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

  /* An older save, once and quietly: the life of its saved worlds and the turning points of its saved civs, as they stand. Story firsts need no seed: they are read from the Story each time. */
  get seeding(): boolean {
    return this.seedOwed
  }

  /* While seeding: the saved worlds' life (an older save's rows may still be back-filled for a few seconds) and the saved civs' turning points; endSeed closes it for good. */
  seed(worlds: readonly SeedWorld[], civs: readonly SeedCiv[]): void {
    if (!this.seedOwed) {
      return
    }
    for (const w of worlds) {
      if (w.rung >= 1) {
        this.add(`life:${w.sysId}.${w.slot}`)
      }
      this.noteRise(w.sysId, w.slot, w.rung, true)
    }
    for (const civ of civs) {
      for (const tp of civ.tps) {
        this.noteTurn(civ.id, tp, true)
      }
    }
  }

  endSeed(): void {
    this.seedOwed = false
  }

  private add(key: string): void {
    if (!this.keys.has(key)) {
      this.keys.add(key)
      this.total += sparksOf(key)
    }
  }
}
