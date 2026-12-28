import { clamp, smooth } from '../base/math'
import type { StorySystem, World } from '../system/storySystem'
import type { Lens } from './lens'

/* A world, or the sun for null, that is out of the picture: where on its edge it shines. */
export interface FarLight {
  readonly world: World | null
  /* The light of the planet it goes round, for a moon. */
  readonly by: FarLight | null
  shown: boolean
  /* How strongly, 0 to 1. */
  a: number
  /* Cells its disc lies beyond the edge; less than none while one sees it. */
  out: number
  x: number
  y: number
  /* How far off the thing itself is, in space's measure. */
  far: number
}

const EDGE_PX = 9
const SILL = { high: 36, from: 116, to: 146 }
/* The keys stand in the corner above. */
const KEYS = { low: 32, from: 285, to: 325 }
const HIT = 12
/* A moon's light stands so far from its planet's, and fades as its planet goes so many cells out of the picture. */
const MOON = { apart: 14, fades: 60 }

/* Where the way to a place out of the picture leaves it, clear of the keys and of her sill. */
export function edgeOf({ w, h }: Pick<Lens, 'w' | 'h'>, wx: number, wy: number): { x: number; y: number } {
  const dx = wx - w / 2
  const dy = wy - h / 2
  const f = Math.min((w / 2 - EDGE_PX) / Math.max(1, Math.abs(dx)), (h / 2 - EDGE_PX) / Math.max(1, Math.abs(dy)))
  const x = Math.round(w / 2 + dx * f)
  return { x, y: Math.round(clamp(h / 2 + dy * f, EDGE_PX + KEYS.low * (1 - smooth(KEYS.from, KEYS.to, x)), h - EDGE_PX - SILL.high * (1 - smooth(SILL.from, SILL.to, Math.abs(x - w / 2))))) }
}

/* Worlds out of the picture still shine as bright stars at its edge, there where they are, so one can always find them and click them. A moon does while its planet is in the picture; the planet's light stands for both later, unless she looks for that moon. */
export class FarLights {
  readonly all: readonly FarLight[]
  /* What she looks for: these are always shown. */
  sought: readonly (World | null)[] = []
  /* This one is drawn as the world it is, and not as a light. */
  drawn: World | null = null

  constructor(system: StorySystem) {
    const all: FarLight[] = []
    for (const world of [null, ...system.worlds]) {
      const by = world === null || world.parent === null ? null : (all.find((e) => e.world === world.parent) ?? null)
      all.push({ world, by, shown: false, a: 0, out: 0, x: 0, y: 0, far: 0 })
    }
    this.all = all
  }

  place(l: Lens, sunR: number): void {
    for (const e of this.all) {
      const { world, by } = e
      const wx = world === null ? l.x(0) : l.wx(world)
      const wy = world === null ? l.y(0) : l.wy(world)
      const q = world === null ? sunR * l.sun * l.z : l.wr(world)
      e.out = Math.max(-q - wx, -q - wy, wx - l.w - q, wy - l.h - q)
      e.a = e.out < 0 ? 0 : by === null || this.sought.includes(world) ? 1 : 1 - smooth(0, MOON.fades, by.out)
      e.shown = e.a > 0
      if (!e.shown) {
        continue
      }
      Object.assign(e, edgeOf(l, wx, wy))
      e.far = Math.hypot(wx - l.w / 2, wy - l.h / 2) / l.z
      if (by?.shown === true) {
        this.aside(e, by, l)
      }
    }
  }

  /* Inward from its planet's light, round which it goes as the moon itself does. */
  private aside(e: FarLight, by: FarLight, l: Lens): void {
    const dx = e.x - by.x
    const dy = e.y - by.y
    const d = Math.hypot(dx, dy)
    if (d >= MOON.apart) {
      return
    }
    const u = l.w / 2 - by.x
    const v = l.h / 2 - by.y
    const long = Math.hypot(u, v) || 1
    const along = (dx * u + dy * v) / long
    const more = Math.sqrt(along * along - d * d + MOON.apart ** 2) - along
    e.x = Math.round(e.x + (u / long) * more)
    e.y = Math.round(e.y + (v / long) * more)
  }

  /* The light that stands for a world: its own, or its planet's. Null while one sees the world itself. */
  of(world: World | null): FarLight | null {
    const e = this.all.find((k) => k.world === world)
    if (e === undefined || e.out < 0) {
      return null
    }
    return e.shown ? e : e.by?.shown === true ? e.by : null
  }

  under(x: number, y: number): FarLight | null {
    let best: FarLight | null = null
    let least = HIT
    for (const e of this.all) {
      const d = Math.hypot(x - e.x, y - e.y)
      if (e.shown && d < least) {
        best = e
        least = d
      }
    }
    return best
  }
}
