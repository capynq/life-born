import { clamp, smooth, type RGB } from '../../base/math'
import type { Screen } from '../../base/screen'
import { Soft } from '../../base/soft'
import { paintLit } from '../../dash/answer/paintAnswer'
import { SILL } from '../../dash/dash.constants'
import type { Flight } from '../../flight/flight'
import { rigPrepsOf } from '../../globes/rigPreps'
import { canLand } from '../../land/ground/groundWorld'
import type { Lore } from '../../lore/lore'
import type { World } from '../../system/storySystem'
import { BEACON } from './road.constants'

const LIT: RGB = [255, 214, 130]

/* From when her flight is first his until he first stood on a ground: a ring round one world that has one, or round its light at the edge of the picture, with tips that run toward it. */
export class Beacon {
  private at: World | null = null
  private readonly share = new Soft(0, BEACON.eager)
  private readonly grounds: readonly World[]
  private t = 0
  /* He flies her: she does not arrive, lie cold or hang at something. */
  private his = false
  /* Seconds she has been far nearer to another. */
  private other = 0

  constructor(private readonly flight: Flight, private readonly lore: Pick<Lore, 'times'>, private readonly calm: boolean) {
    const { system } = flight
    const firm = (w: World): boolean => canLand(rigPrepsOf(system)[w.id].prep)
    this.grounds = system.worlds.filter((w) => firm(w) && (w.parent === null || !firm(w.parent)))
  }

  private get on(): boolean {
    return this.his && this.lore.times('land') === 0
  }

  /* Where to go first; null once he has been on a ground. */
  get to(): World | null {
    return this.on ? this.at : null
  }

  private get over(): boolean {
    const { ship } = this.flight
    return this.at !== null && Math.hypot(ship.x - this.at.x, ship.y - this.at.y) < this.at.r * BEACON.over
  }

  /* The nearest at first, a planet before its moon. It stays with that one however he passes it, and goes over only where he flies to another and is there for a while. */
  private seek(dt: number): void {
    const { ship } = this.flight
    const off = (w: World): number => Math.max(0, Math.hypot(w.x - ship.x, w.y - ship.y) - w.r)
    const best = this.grounds.reduce<World | null>((k, w) => (k === null || off(w) < off(k) ? w : k), null)
    const stays = best === null || (this.at !== null && off(best) >= off(this.at) * BEACON.nearer)
    this.other = stays ? 0 : this.other + dt
    if (!stays && (this.at === null || this.other > BEACON.long)) {
      this.at = best
      this.other = 0
    }
  }

  step(dt: number, his: boolean): void {
    this.his = his
    if (!this.on && this.share.x === 0) {
      return
    }
    this.t += this.calm ? 0 : dt
    if (this.on) {
      this.seek(dt)
    }
    this.share.step(this.on && !this.over ? 1 : 0, dt)
  }

  /* The view of the whole system shows where all of it is by itself. */
  paint(s: Screen, sill: number): void {
    const { at, flight: { lens, far } } = this
    const a = clamp(this.share.x) * sill * (1 - lens.all)
    if (at === null || a < 0.03) {
      return
    }
    const light = far.of(at)
    if (light !== null) {
      paintLit(s, [{ x: light.x, y: light.y, r: 0 }], this.t, a)
      this.tips(s, light.x, light.y, null, a)
      return
    }
    const [x, y, r] = [lens.wx(at), lens.wy(at), lens.wr(at)]
    paintLit(s, [{ x, y: y - r, r }], this.t, a)
    this.tips(s, x, y, r + BEACON.off, a)
  }

  /* Three small tips from her toward it, one lit after the other: `off` before a world he sees, and right beside her for one out of the picture. */
  private tips(s: Screen, x: number, y: number, off: number | null, a: number): void {
    const { px, py } = this.flight.lens
    const [dx, dy] = [x - px, y - py]
    const d = Math.hypot(dx, dy)
    const [u, v] = [dx / d, dy / d]
    for (let k = 0; k < BEACON.tips; k++) {
      const way = off === null ? BEACON.her + k * BEACON.apart : d - off - (BEACON.tips - 1 - k) * BEACON.apart
      if (way < BEACON.her || way > d) {
        continue
      }
      const lit = this.calm ? 1 : 0.35 + 0.65 * smooth(0.5, 1, Math.cos((this.t / BEACON.beatS - k / BEACON.tips) * Math.PI * 2))
      const [cx, cy] = [px + u * way, py + v * way]
      if (cy < s.h - SILL.high) {
        tip(s, cx, cy, u, v, a * lit)
      }
    }
  }
}

function tip(s: Screen, x: number, y: number, u: number, v: number, a: number): void {
  for (let i = 0; i <= BEACON.arm; i++) {
    for (const side of i === 0 ? [0] : [-1, 1]) {
      const [cx, cy] = [Math.round(x - u * i - v * i * side), Math.round(y - v * i + u * i * side)]
      s.ink(cx + 1, cy + 1, [6, 8, 16], a * 0.6)
      s.ink(cx, cy, LIT, a)
    }
  }
}
