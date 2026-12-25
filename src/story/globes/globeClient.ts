import { reducedMotion } from '../../ui/motion'
import type { Place } from '../grow/places'
import type { StorySystem } from '../system/storySystem'
import { FRESH_R, FRESH_S, GLOBE_MOST } from './globes.constants'
import { SUN_ID, type Facing, type FromGlobes, type Picture, type ToGlobes } from './messages'
import { rigPrepsOf } from './rigPreps'

/* A picture as the page lays it on the screen, its body in the middle; a cell's top byte says how solid it is: 0 nothing, LIGHT light laid over, else the body itself. */
export interface Sheet {
  r: number
  size: number
  made: boolean
  cells: Uint32Array
}

/* Beside the pictures the worlds are shown by there may be one apart of each, of a size of its own. */
const apartOf = (id: number): number => -2 - id

interface Slot {
  sheet: Sheet | null
  asked: boolean
  at: number
  r: number
}

/* The page's end of the globes: it asks for a picture when one is due, shows the last one that came, and never waits. */
export class GlobeClient {
  private readonly worker = new Worker(new URL('./globe.worker.ts', import.meta.url), { type: 'module' })
  private readonly slots = new Map<number, Slot>()
  private readonly turns = new Map<number, number>()
  private readonly places = new Map<number, readonly Place[]>()
  private readonly beds = new Map<number, readonly number[]>()
  /* Buffers the worker is done with, to be filled again. */
  private readonly spares: ArrayBuffer[] = []
  /* The system these pictures are of; what was asked for an earlier one may still come. */
  private gen = 0

  constructor() {
    this.worker.addEventListener('message', ({ data }: MessageEvent<FromGlobes>) => {
      if (data.gen === this.gen) {
        this.take(data.picture)
      } else {
        this.spares.push(data.picture.buffer)
      }
    })
  }

  open(system: StorySystem, facing: Facing | null): void {
    this.gen++
    this.slots.clear()
    this.turns.clear()
    this.places.clear()
    this.beds.clear()
    this.tell(system, true, facing)
  }

  /* The same worlds have changed: each goes on showing its last picture until the new one is made. */
  renew(system: StorySystem): void {
    this.tell(system, false, null)
  }

  /* How far a world is turned beside its own spin, null while its surface is still to come: where the ground one lands on lies depends on it. */
  turnOf(id: number): number | null {
    return this.turns.get(id) ?? null
  }

  /* What is worth coming down for on a world, none while its surface is still to come. */
  placesOn(id: number): readonly Place[] {
    return this.places.get(id) ?? []
  }

  /* The cells the old ship may lie on, were it her world. */
  bedsOn(id: number): readonly number[] {
    return this.beds.get(id) ?? []
  }

  private tell(system: StorySystem, anew: boolean, facing: Facing | null): void {
    this.post({ type: 'system', sun: system.facts.look, worlds: rigPrepsOf(system), still: reducedMotion(), anew, facing })
  }

  /* The most wanted first: the one she is told to fly to, then by how near they are. */
  sort(system: StorySystem, x: number, y: number, goal: number): void {
    const near = system.worlds.map((w) => ({ id: w.id, d: w.id === goal ? -Infinity : Math.hypot(w.x - x, w.y - y) - w.r })).sort((a, b) => a.d - b.d)
    this.post({ type: 'order', ids: near.map((w) => w.id) })
  }

  /* The picture of a world at radius `r` lit from bearing `light`, as fresh as it is: null until the first one came. One asked for `apart` never takes the place of the one the world is shown by. */
  world(id: number, r: number, light: number, time: number, nowS: number, apart = false): Sheet | null {
    const slot = this.slot(apart ? apartOf(id) : id)
    const size = Math.max(3, Math.round(Math.min(GLOBE_MOST, r) * 2) / 2)
    if (this.due(slot, size, nowS)) {
      this.post({ type: 'globe', gen: this.gen, ask: { id, r: size, lx: Math.cos(light), ly: Math.sin(light), time, buffer: this.spares.pop() ?? null, apart } })
    }
    return slot.sheet
  }

  sun(r: number, turn: number, time: number, nowS: number): Sheet | null {
    const slot = this.slot(SUN_ID)
    const size = Math.round(Math.min(GLOBE_MOST, r) * 2) / 2
    if (this.due(slot, size, nowS)) {
      this.post({ type: 'sun', gen: this.gen, r: size, turn, time, buffer: this.spares.pop() ?? null })
    }
    return slot.sheet
  }

  private slot(id: number): Slot {
    let slot = this.slots.get(id)
    if (slot === undefined) {
      slot = { sheet: null, asked: false, at: -1, r: 0 }
      this.slots.set(id, slot)
    }
    return slot
  }

  private due(slot: Slot, r: number, nowS: number): boolean {
    if (slot.asked || (slot.r === r && nowS - slot.at < FRESH_S * Math.max(1, r / FRESH_R) ** 2)) {
      return false
    }
    slot.asked = true
    slot.at = nowS
    slot.r = r
    return true
  }

  private take({ id, r, size, made, turn, places, beds, buffer, apart }: Picture): void {
    const slot = this.slot(apart === true ? apartOf(id) : id)
    slot.asked = false
    if (slot.sheet !== null) {
      this.spares.push(slot.sheet.cells.buffer as ArrayBuffer)
    }
    if (made) {
      this.turns.set(id, turn)
    }
    if (places !== undefined) {
      this.places.set(id, places)
    }
    if (beds !== undefined) {
      this.beds.set(id, beds)
    }
    slot.sheet = { r, size, made, cells: new Uint32Array(buffer) }
  }

  private post(message: ToGlobes): void {
    const buffer = message.type === 'globe' ? message.ask.buffer : message.type === 'sun' ? message.buffer : null
    this.worker.postMessage(message, buffer === null ? [] : [buffer])
  }
}
