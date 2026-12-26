import { smooth, wrap } from '../base/math'
import type { Screen } from '../base/screen'
import type { Sheet } from '../globes/globeClient'
import { placeOf } from '../land/spot'
import { rays } from '../paint/space'
import type { World } from '../system/storySystem'
import { GLEAM, LATER, PLACED, STEEL, WARM } from './glint.constants'
import { oldWorldOf } from './oldWorld'
import { hangNow, isNear, shownAt, type GlintPorts } from './onWorld'
import { Tiny } from './tiny'

/* How bright the metal is at a time: dark for long, then it swells and fades. */
export function gleamAt(t: number): number {
  const k = wrap(t, GLEAM.every) / GLEAM.lasts
  return k >= 1 ? 0 : smooth(0, 0.35, k) * (1 - smooth(0.35, 1, k))
}

/* The old ship's hull in the sun, seen from space where she truly lies. From afar her whole world gleams. */
export class Glint {
  private readonly tiny: Tiny

  constructor(private readonly ports: GlintPorts) {
    this.tiny = new Tiny(ports)
  }

  /* Once her world is near, one of its dry places is hers for good: one that lies in the light. */
  find(w: World): void {
    const { finds, globes } = this.ports
    const beds = globes.bedsOn(w.id)
    if (finds.place === null || finds.place.spot >= 0 || beds.length === 0) {
      return
    }
    const hangs = [hangNow(this.ports, w), hangNow(this.ports, w, LATER)]
    const worth = (cell: number): number => Math.min(...hangs.map((h) => {
      const { x, y, front, lit } = placeOf(h, cell)
      return (front ? 1 : 0) + lit - Math.hypot(x, y) * 0.5
    }))
    finds.lies(beds.reduce((best, cell) => (worth(cell) > worth(best) ? cell : best)))
  }

  step(): void {
    const { flight, finds } = this.ports
    const w = finds.place !== null && finds.place.spot < 0 ? oldWorldOf(flight.system, finds) : null
    if (w !== null && isNear(this.ports, w)) {
      this.find(w)
    }
  }

  paint(p: Screen): void {
    const { flight, finds, calm } = this.ports
    const a = gleamAt(flight.t) * (calm ? GLEAM.calm : 1)
    const w = a > 0.02 ? oldWorldOf(flight.system, finds) : null
    const at = w === null ? null : shownAt(this.ports, w, finds.place?.spot ?? -1)
    if (at === null || at.lit <= PLACED.sun) {
      return
    }
    const x = Math.round(at.x)
    const y = Math.round(at.y)
    p.glow(x, y, GLEAM.glow * (calm ? 0.6 : 1), WARM, 0.6 * a, 4)
    rays(p, x, y, calm ? 1 : Math.round((at.r > 0 ? GLEAM.rays : GLEAM.far) * a), STEEL, a)
    p.ink(x, y, STEEL, a)
  }

  private get known(): World | null {
    const { flight, finds } = this.ports
    return (finds.place?.spot ?? -1) < 0 ? null : oldWorldOf(flight.system, finds)
  }

  /* The world she is known to lie on, until her lens is taken. */
  get sought(): World | null {
    return this.ports.flight.needs.grown.owns('lens') ? null : this.known
  }

  /* The same world, once he stood by her or read a part of her: then one knows what gleams there. */
  get met(): World | null {
    const { known, told } = this.ports.finds
    return known || told.size > 0 ? this.sought : null
  }

  /* Her world in the empty place of the lens, once it was seen from near. */
  face(nowS: number): Sheet | null {
    return this.tiny.of(this.known, nowS)
  }
}
