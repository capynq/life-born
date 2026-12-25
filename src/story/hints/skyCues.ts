import type { FlightScene } from '../play/flightScene'
import { rigPrepsOf } from '../globes/rigPreps'
import type { Finds } from '../hands/finds'
import { canLand } from '../land/ground/groundWorld'
import { REACH } from '../scan/space/space.constants'
import type { World } from '../system/storySystem'
import type { Act, Cue, Place } from './cue'
import { SKY_CUE } from './hints.constants'
import { Looked } from './looked'

/* What can be done now while she flies, and what of it was done. */
export class SkyCues {
  private readonly looked = new Looked()
  private going = false

  constructor(private readonly scene: FlightScene, private readonly finds: Finds, private readonly did: (act: Act) => void) {}

  /* The world she could be brought down on by a click. */
  private get under(): World | null {
    const { ship, system } = this.scene.flight
    const { world } = ship.field
    return world !== null && Math.hypot(ship.x - world.x, ship.y - world.y) < world.r * SKY_CUE.over && canLand(rigPrepsOf(system)[world.id].prep) ? world : null
  }

  get place(): Place {
    return this.under === null ? 'fly' : 'over'
  }

  step(): void {
    const { scout, flight } = this.scene
    if (scout !== null && this.looked.told(scout.ray)) {
      this.did('scan')
    }
    const going = flight.pilot.goal !== null
    if (going && !this.going) {
      this.did('go')
    }
    this.going = going
  }

  cues(): readonly Cue[] {
    const { scout, share } = this.scene
    if (share < 1 || scout === null || scout.ray.up.x > 0.1) {
      return []
    }
    return [this.scan(), this.land(), this.go()].filter((k) => k !== null)
  }

  /* The nearest world in reach that nothing is known of. */
  private scan(): Cue | null {
    const { lens, ship, system } = this.scene.flight
    const reach = lens.h * REACH.share
    let best = reach
    let out: World | null = null
    for (const w of system.worlds) {
      const d = (Math.hypot(w.x - ship.x, w.y - ship.y) - w.r) * lens.z
      if (d < best && lens.x(w.x) > 0 && lens.x(w.x) < lens.w && !this.finds.scanned(system.facts.planets[w.planet].slot, w.moon)) {
        best = d
        out = w
      }
    }
    return out === null ? null : { act: 'scan', ...this.top(out) }
  }

  /* The top of a world, or as high on it as the picture lets one read. */
  private top(w: World): { x: number; y: number } {
    const { lens } = this.scene.flight
    return { x: lens.x(w.x), y: Math.max(lens.y(w.y) - w.r * lens.z, lens.py - lens.h * SKY_CUE.high) }
  }

  /* On the disc, clear of herself. */
  private land(): Cue | null {
    const w = this.under
    if (w === null) {
      return null
    }
    const { lens } = this.scene.flight
    const dx = lens.x(w.x) - lens.px
    const dy = lens.y(w.y) - lens.py
    const d = Math.hypot(dx, dy)
    const far = Math.max(SKY_CUE.clear, Math.min(d, w.r * lens.z * 0.7))
    return { act: 'land', x: lens.px + (d < 4 ? 0 : (dx / d) * far), y: lens.py + (d < 4 ? -far : (dy / d) * far) }
  }

  /* The world that helps with what she lacks, else the nearest she is not at; or its light at the edge of the picture. */
  private go(): Cue | null {
    const { ship, system, pilot, far } = this.scene.flight
    if (pilot.goal !== null || this.under !== null || ship.main.x > SKY_CUE.idle) {
      return null
    }
    const w = this.scene.voice?.marks.wanted(ship.x, ship.y) ?? system.worlds.filter((k) => k !== ship.field.world && k.parent === null).sort((a, b) => Math.hypot(a.x - ship.x, a.y - ship.y) - Math.hypot(b.x - ship.x, b.y - ship.y)).at(0)
    if (w === undefined) {
      return null
    }
    const light = far.all.find((k) => k.world === w && k.shown)
    return light === undefined ? { act: 'go', ...this.top(w) } : { act: 'go', x: light.x, y: light.y }
  }
}
