import { clamp, smooth } from '../base/math'
import type { StorySystem, World } from '../system/storySystem'
import type { Lens } from './lens'

/* A world, or the sun for null, that is out of the picture: where on its edge it shines. */
export interface FarLight {
  world: World | null
  shown: boolean
  x: number
  y: number
  /* How far off the thing itself is, in space's measure. */
  far: number
}

const EDGE_PX = 9
const SILL = { high: 36, from: 90, to: 125 }

/* Worlds out of the picture still shine as bright stars at its edge, there where they are, so one can always find them and click them. */
export class FarLights {
  readonly all: FarLight[]

  constructor(system: StorySystem) {
    this.all = [null, ...system.worlds.filter((w) => w.parent === null)].map((world) => ({ world, shown: false, x: 0, y: 0, far: 0 }))
  }

  place(l: Lens, sunR: number): void {
    for (const e of this.all) {
      const wx = l.x(e.world?.x ?? 0)
      const wy = l.y(e.world?.y ?? 0)
      const q = (e.world?.r ?? sunR) * l.z
      e.shown = !(wx > -q && wy > -q && wx < l.w + q && wy < l.h + q)
      if (!e.shown) {
        continue
      }
      const dx = wx - l.w / 2
      const dy = wy - l.h / 2
      const f = Math.min((l.w / 2 - EDGE_PX) / Math.max(1, Math.abs(dx)), (l.h / 2 - EDGE_PX) / Math.max(1, Math.abs(dy)))
      e.x = Math.round(l.w / 2 + dx * f)
      e.y = Math.round(clamp(l.h / 2 + dy * f, EDGE_PX, l.h - EDGE_PX - SILL.high * (1 - smooth(SILL.from, SILL.to, Math.abs(e.x - l.w / 2)))))
      e.far = Math.hypot(dx, dy) / l.z
    }
  }

  under(x: number, y: number): FarLight | null {
    return this.all.find((e) => e.shown && Math.hypot(x - e.x, y - e.y) < 12) ?? null
  }
}
