import { smooth, wrap } from '../base/math'
import type { Screen } from '../base/screen'
import type { Sheet } from '../globes/globeClient'
import type { World } from '../system/storySystem'
import { DEPTH, GLEAM, PALE, RIFT, VIOLET } from './glint.constants'
import { worldAt } from './oldWorld'
import { isNear, shownAt, type GlintPorts } from './onWorld'
import { Tiny } from './tiny'

const BESIDE = [[0, -1], [0, 1], [-1, 0], [1, 0]] as const

const swell = (k: number): number => (k <= 0 || k >= 1 ? 0 : smooth(0, 0.4, k) * (1 - smooth(0.4, 1, k)))

/* How bright the rift is at a time: two beats, a weak and a strong one, and dark for long; never while the old ship gleams. */
export function beatAt(t: number): number {
  const k = wrap(t + GLEAM.every / 2, GLEAM.every)
  return Math.max(0.55 * swell(k / RIFT.beat), swell((k - RIFT.next) / RIFT.beat))
}

/* The light in the depth of the cleft, seen from space: a heart that beats in a crack of the ground, by day and by night. She has an eye for it once she has her eye, until the lump is hers. */
export class Rift {
  private readonly tiny: Tiny
  /* She has seen its world from near. */
  private near = false

  constructor(private readonly ports: GlintPorts) {
    this.tiny = new Tiny(ports)
  }

  private get world(): World | null {
    const { flight, finds } = this.ports
    const { grown } = flight.needs
    return grown.has('eye') && !grown.owns('gleam') ? worldAt(flight.system, finds.rift) : null
  }

  step(): void {
    const w = this.near ? null : this.world
    this.near ||= w !== null && isNear(this.ports, w)
  }

  paint(p: Screen): void {
    const { flight, finds, calm } = this.ports
    const a = beatAt(flight.t) * (calm ? GLEAM.calm : 1)
    const w = a > 0.02 ? this.world : null
    const at = w === null ? null : shownAt(this.ports, w, finds.rift?.spot ?? -1)
    if (at === null) {
      return
    }
    const x = Math.round(at.x)
    const y = Math.round(at.y)
    p.glow(x, y, (at.r > 0 ? RIFT.glow : RIFT.far) * (calm ? 0.6 : 1), VIOLET, 0.75 * a, 4)
    /* It opens from its middle, as wide as the disc lets it. */
    const wide = Math.min(RIFT.way.length >> 1, at.r / RIFT.share) * a
    const crack = RIFT.way.map((j, k) => ({ i: k - (RIFT.way.length >> 1), j })).filter(({ i }) => Math.abs(i) <= wide)
    /* Its dark walls, so that it stands out from ice in the sun. */
    if (at.r > 0) {
      crack.forEach(({ i, j }) => BESIDE.forEach(([u, v]) => p.ink(x + i + u, y + j + v, DEPTH, RIFT.walls * a)))
    }
    crack.forEach(({ i, j }) => p.ink(x + i, y + j, Math.abs(i) < 2 ? PALE : VIOLET, a))
  }

  private get known(): World | null {
    const { flight, finds } = this.ports
    const { rift } = finds
    return rift !== null && (this.near || finds.scanned(rift.slot, rift.moon)) ? worldAt(flight.system, rift) : null
  }

  /* The world she knows it to be on, until the lump is hers. */
  get sought(): World | null {
    return this.ports.flight.needs.grown.owns('gleam') ? null : this.known
  }

  /* The same world, once her scanner has told of it. */
  get met(): World | null {
    const { finds } = this.ports
    const { rift } = finds
    return rift !== null && finds.scanned(rift.slot, rift.moon) ? this.sought : null
  }

  /* Its world in the empty place of the lump, once it was seen from near or her scanner has told of it. */
  face(nowS: number): Sheet | null {
    return this.tiny.of(this.known, nowS)
  }
}
