import { smooth, wrap } from '../base/math'
import type { Screen } from '../base/screen'
import type { Flight } from '../flight/flight'
import type { GlobeClient, Sheet } from '../globes/globeClient'
import { rigPrepsOf } from '../globes/rigPreps'
import type { Finds } from '../hands/finds'
import { hangOf, placeOf, type Hang } from '../land/spot'
import { rays } from '../paint/space'
import { globeTime, type World } from '../system/storySystem'
import { GLEAM, LATER, PLACED, STEEL, TINY, TINY_LIFT, WARM } from './glint.constants'
import { oldWorldOf } from './oldWorld'

export interface GlintPorts {
  flight: Flight
  globes: GlobeClient
  finds: Finds
  /* The game's own time when she came to this star. */
  since: number
  calm: boolean
}

/* How bright the metal is at a time: dark for long, then it swells and fades. */
export function gleamAt(t: number): number {
  const k = wrap(t, GLEAM.every) / GLEAM.lasts
  return k >= 1 ? 0 : smooth(0, 0.35, k) * (1 - smooth(0.35, 1, k))
}

function lifted(c: number): number {
  const up = (v: number): number => Math.round(255 * ((v & 255) / 255) ** TINY_LIFT)
  return (c & 0xff000000) | (up(c >> 16) << 16) | (up(c >> 8) << 8) | up(c)
}

/* The old ship's hull in the sun, seen from space where she truly lies. From afar her whole world gleams. */
export class Glint {
  private tiny: Sheet | null = null

  constructor(private readonly ports: GlintPorts) {}

  private hang(w: World, later = 0): Hang {
    const { flight, globes, since } = this.ports
    const far = Math.hypot(w.x, w.y) || 1
    return hangOf(rigPrepsOf(flight.system)[w.id].prep, { x: -w.x / far, y: -w.y / far }, globeTime(since, flight.t) + later, globes.turnOf(w.id) ?? 0)
  }

  /* Once her world is near, one of its dry places is hers for good: one that lies in the light. */
  find(w: World): void {
    const { finds, globes } = this.ports
    const beds = globes.bedsOn(w.id)
    if (finds.place === null || finds.place.spot >= 0 || beds.length === 0) {
      return
    }
    const hangs = [this.hang(w), this.hang(w, LATER)]
    const worth = (cell: number): number => Math.min(...hangs.map((h) => {
      const { x, y, front, lit } = placeOf(h, cell)
      return (front ? 1 : 0) + lit - Math.hypot(x, y) * 0.5
    }))
    finds.lies(beds.reduce((best, cell) => (worth(cell) > worth(best) ? cell : best)))
  }

  step(): void {
    const { flight, finds } = this.ports
    const w = finds.place !== null && finds.place.spot < 0 ? oldWorldOf(flight.system, finds) : null
    if (w !== null && w.r * flight.lens.z >= PLACED.from && flight.lens.sees(w.x, w.y, 0)) {
      this.find(w)
    }
  }

  /* Where it gleams on the picture, and how far its rays go; null where one cannot see it. */
  private at(w: World): { x: number; y: number; long: number } | null {
    const { flight: { lens, far }, finds } = this.ports
    const r = w.r * lens.z
    const [x, y] = [lens.x(w.x), lens.y(w.y)]
    if (r < PLACED.from) {
      const light = far.all.find((k) => k.shown && k.world === (w.parent ?? w))
      return { x: light?.x ?? x, y: light?.y ?? y, long: GLEAM.far }
    }
    const spot = finds.place?.spot ?? -1
    if (spot < 0 || !lens.sees(w.x, w.y, w.r)) {
      const light = far.all.find((k) => k.shown && k.world === w)
      return light === undefined ? null : { x: light.x, y: light.y, long: GLEAM.far }
    }
    const on = placeOf(this.hang(w), spot)
    return on.front && on.lit > PLACED.sun && Math.hypot(on.x, on.y) < PLACED.rim ? { x: x + on.x * r, y: y + on.y * r, long: GLEAM.rays } : null
  }

  paint(p: Screen): void {
    const { flight, finds, calm } = this.ports
    const a = gleamAt(flight.t) * (calm ? GLEAM.calm : 1)
    const w = a > 0.02 ? oldWorldOf(flight.system, finds) : null
    const at = w === null ? null : this.at(w)
    if (at === null) {
      return
    }
    const x = Math.round(at.x)
    const y = Math.round(at.y)
    p.glow(x, y, GLEAM.glow * (calm ? 0.6 : 1), WARM, 0.6 * a, 4)
    rays(p, x, y, calm ? 1 : Math.round(at.long * a), STEEL, a)
    p.ink(x, y, STEEL, a)
  }

  /* Her world as small as it goes into the lens, in its own colours, once it was seen from near; asked for until it is made, then kept. */
  face(nowS: number): Sheet | null {
    const { flight, globes, finds, since } = this.ports
    const w = (finds.place?.spot ?? -1) < 0 ? null : oldWorldOf(flight.system, finds)
    if (w === null || this.tiny !== null) {
      return this.tiny
    }
    const sheet = globes.world(w.id, TINY, Math.atan2(-w.y, -w.x), globeTime(since, flight.t), nowS)
    if (sheet?.made === true && sheet.r === TINY) {
      this.tiny = { ...sheet, cells: sheet.cells.slice(0, sheet.size * sheet.size).map(lifted) }
    }
    return this.tiny
  }
}
