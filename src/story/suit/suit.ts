import { clamp, smooth } from '../base/math'
import type { GroundKey } from '../hands/finds'
import type { Thing } from '../hands/things/load'
import type { Cell } from '../land/here'
import type { Tells } from '../land/pilot/pilot'
import { Drape } from './cloak/drape'
import type { Wind } from './cloak/wind'
import { PLACES } from './offer/offer.constants'
import type { Reach } from './offer/reach'
import { DONS, GARBS, isGarb, PATCHES, type Garb, type Kind } from './suit.constants'

/* A piece of his that lies somewhere. */
export interface Lying extends GroundKey, Cell {
  garb: Garb
}

/* As a save keeps it; what is as it was at first is left out. */
export interface SuitState {
  worn?: Garb[]
  lies?: Lying[]
  /* The cloth of each patch of the cloak, the first one sewn first. */
  patches?: number[]
  torn?: number
  /* Those he has had on, besides those on him. */
  wore?: Garb[]
  /* The villages that sewed at it, by their keys. */
  by?: string[]
}

/* A cloak that lies there is drawn from its shape: its patches as digits behind a 1. */
const DIGIT = 8
export const shapeOf = (patches: readonly number[]): number => patches.reduce((n, k) => n * DIGIT + k, 1)
export const patchesOf = (shape: number): number[] => (shape < DIGIT ? [] : [...patchesOf(Math.floor(shape / DIGIT)), shape % DIGIT])

/* The pieces of the suit he has: one of each kind on him, the others where he laid them down. */
export class Suit {
  /* For tests and tools: both lie beside him where he comes down. */
  static soon = false
  /* For calm eyes the cloth does not flutter. */
  calm = false
  /* One of those who live here fears his mask just now. */
  feared = false
  /* There is air here, and how it goes, in cells a second; how much of a storm is over him. */
  air = false
  wind: Wind = { x: 0, y: 0 }
  storm = 0
  /* How far his hand has the mask off already, 0 to 1. */
  doffs = 0
  /* He hangs under his open cloak in this step. */
  sailing = false
  /* The universe he is in, and what can be had at this star: what he is offered, and where, is drawn from these. */
  seed = 0
  reach: Reach = { places: PLACES, people: true }
  /* The den of those who hunt on this ground, and the village he last turned something bad from, by its seed. */
  den: Cell | null = null
  saved: number | null = null
  /* The mask he is offered as it lies there, and on which ground. */
  offer: { readonly key: GroundKey; readonly thing: Thing } | null = null
  readonly drape = new Drape()
  private worn: Partial<Record<Kind, Garb>> = {}
  private lies: Lying[] = []
  private sewn: number[] = []
  private rent = 0
  private by: string[] = []
  private had = new Set<Garb>()
  private last: Garb | null = null
  private since = Infinity

  at(seed: number, reach: Reach): void {
    this.seed = seed
    this.reach = reach
  }

  wears(garb: Garb): boolean {
    return this.worn[GARBS[garb].kind] === garb
  }

  /* On him, or lying where he left it. */
  owns(garb: Garb): boolean {
    return this.wears(garb) || this.lies.some((k) => k.garb === garb)
  }

  /* He has had it on, now or once. */
  wore(garb: Garb): boolean {
    return this.had.has(garb)
  }

  get patches(): readonly number[] {
    return this.sewn
  }

  /* 0 whole, 1 in rags. */
  get torn(): number {
    return this.rent
  }

  /* He put it on no longer ago than so many seconds. */
  fresh(garb: Garb, s: number): boolean {
    return this.wears(garb) && this.last === garb && this.since < s
  }

  /* How far it is open over him. */
  get canopy(): number {
    return this.wears('cloak') ? this.drape.open : 0
  }

  /* It is spread over him, and his hands hold it. */
  get spread(): boolean {
    return this.canopy > 0.3
  }

  /* On him; the one it takes the place of is given back, and lies nowhere yet. */
  wear(garb: Garb): Garb | null {
    const { kind } = GARBS[garb]
    const was = this.worn[kind] ?? null
    this.lies = this.lies.filter((k) => k.garb !== garb)
    this.worn[kind] = garb
    this.had.add(garb)
    this.last = garb
    this.since = 0
    return was === garb ? null : was
  }

  /* Off him, and it lies there. */
  lay(garb: Garb, key: GroundKey, { col, row }: Cell): void {
    const { kind } = GARBS[garb]
    if (this.worn[kind] === garb) {
      delete this.worn[kind]
    }
    const { sysId, slot, moon, spot } = key
    this.lies = [...this.lies.filter((k) => k.garb !== garb), { garb, sysId, slot, moon, spot, col, row }]
  }

  /* Those that lie on a world. */
  on({ sysId, slot, moon }: GroundKey): readonly Lying[] {
    return this.lies.filter((k) => k.sysId === sysId && k.slot === slot && k.moon === moon)
  }

  /* Where each that he owns has come to rest. */
  notes(key: GroundKey, things: readonly Thing[]): void {
    for (const k of things) {
      if (isGarb(k.kind) && k.air === null) {
        const was = this.lies.find((q) => q.garb === k.kind)
        if (was !== undefined && (was.col !== k.col || was.row !== k.row || was.spot !== key.spot)) {
          this.lay(k.kind, key, k)
        }
      }
    }
  }

  /* One more patch, while it has room for one. */
  sew(cloth: number): void {
    if (this.sewn.length < PATCHES) {
      this.sewn = [...this.sewn, cloth]
    }
  }

  /* A village that has sewed at it does so once. */
  thanks(key: string): void {
    this.by = [...this.by, key]
  }

  sewnBy(key: string): boolean {
    return this.by.includes(key)
  }

  tear(much: number): void {
    this.rent = clamp(this.rent + much)
  }

  mend(much = 1): void {
    this.rent = clamp(this.rent - much)
  }

  step(dt: number): void {
    this.since += dt
  }

  /* What his hand does as he puts one on or takes it off: up to his glass, or to the clasp at his throat. */
  get tells(): Tells | null {
    return this.doffs > 0 ? 'sight' : this.since > DONS.s || this.last === null ? null : this.last === 'mask' ? 'sight' : 'throat'
  }

  get telling(): number {
    return this.doffs > 0 ? smooth(0, DONS.lifts, this.doffs) : smooth(0, DONS.eases, this.since) * smooth(DONS.s, DONS.s - DONS.eases, this.since)
  }

  get state(): SuitState | undefined {
    const worn = Object.values(this.worn)
    const wore = [...this.had].filter((k) => !worn.includes(k))
    const out: SuitState = {
      ...(worn.length > 0 ? { worn } : {}),
      ...(this.lies.length > 0 ? { lies: this.lies.map((k) => ({ ...k })) } : {}),
      ...(this.sewn.length > 0 ? { patches: [...this.sewn] } : {}),
      ...(this.rent > 0 ? { torn: this.rent } : {}),
      ...(wore.length > 0 ? { wore } : {}),
      ...(this.by.length > 0 ? { by: [...this.by] } : {}),
    }
    return Object.keys(out).length > 0 ? out : undefined
  }

  restore(kept: SuitState | undefined): void {
    this.worn = Object.fromEntries((kept?.worn ?? []).map((k) => [GARBS[k].kind, k]))
    this.lies = (kept?.lies ?? []).map((k) => ({ ...k }))
    this.sewn = [...(kept?.patches ?? [])]
    this.rent = kept?.torn ?? 0
    this.by = [...(kept?.by ?? [])]
    this.had = new Set([...(kept?.worn ?? []), ...(kept?.wore ?? [])])
    this.last = null
    this.since = Infinity
  }
}
