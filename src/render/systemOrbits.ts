import { WORLD_PER_X, drawnOffsetInto, drawnOrbitRadius, type Offset, type PlanetSpec } from '../systems'
import { bayer } from './dither'
import type { Framebuffer } from './framebuffer'
import { groundPut } from './groundPut'
import type { DiscShape } from './birthDisc/discPicture'
import { DISC_MOAT_PX } from './birthDisc/disc.constants'
import { ORBIT_CLEAR_PX, ORBIT_INK, ORBIT_SAMPLES, TRAIL_GAIN, TRAIL_HOT, TRAIL_HOT_INK, TRAIL_INK, TRAIL_LEAST, TRAIL_MOST, TRAIL_WHOLE } from './systemSpace.constants'

const TAU = 2 * Math.PI

/* An orbit as it is drawn, in world units from its star, with each sample's bearing. */
interface BakedOrbit {
  x: Float32Array
  y: Float32Array
  bearing: Float32Array
}

const baked = new WeakMap<PlanetSpec, BakedOrbit>()
const now: Offset = { dx: 0, dy: 0 }

function orbitOf(p: PlanetSpec): BakedOrbit {
  const held = baked.get(p)
  if (held !== undefined) {
    return held
  }
  const a = p.x * WORLD_PER_X
  const b = a * Math.sqrt(1 - p.e * p.e)
  const cosW = Math.cos(p.omega)
  const sinW = Math.sin(p.omega)
  const out: BakedOrbit = { x: new Float32Array(ORBIT_SAMPLES + 1), y: new Float32Array(ORBIT_SAMPLES + 1), bearing: new Float32Array(ORBIT_SAMPLES + 1) }
  for (let k = 0; k <= ORBIT_SAMPLES; k++) {
    const E = (TAU * k) / ORBIT_SAMPLES
    const px = a * (Math.cos(E) - p.e)
    const py = b * Math.sin(E)
    const len = Math.hypot(px, py)
    const s = drawnOrbitRadius(len / WORLD_PER_X) / len
    out.x[k] = (px * cosW - py * sinW) * s
    out.y[k] = (px * sinW + py * cosW) * s
    out.bearing[k] = Math.atan2(out.y[k], out.x[k])
  }
  baked.set(p, out)
  return out
}

/* The orbit of a planet drawn at radius `worldPx`, as a quiet line that brightens behind the planet: where it came from and how fast it goes. The quiet part is every other pixel along the line, counted on the star's own pixel grid, so the dots stand still while the view zooms or the planet moves; neighbouring orbits take turns, so close ones do not line up in bars. It stops short of the planet and of its birth disc. */
export function drawOrbit(fb: Framebuffer, cx: number, cy: number, ppw: number, p: PlanetSpec, worldPx: number, t: number, alpha: number, disc: DiscShape | null = null): void {
  const orbit = orbitOf(p)
  const ox = Math.round(cx)
  const oy = Math.round(cy)
  drawnOffsetInto(now, p.x, p.e, p.omega, p.m0, p.period, t)
  const at = Math.atan2(now.dy, now.dx)
  const trail = Math.min(TRAIL_MOST, TRAIL_GAIN / Math.sqrt(p.x) + TRAIL_LEAST)
  const clear = worldPx + ORBIT_CLEAR_PX
  const moat = disc === null ? 0 : disc.outer + DISC_MOAT_PX
  const cos = disc === null ? 1 : Math.cos(disc.lean)
  const sin = disc === null ? 0 : Math.sin(disc.lean)
  const deep = disc === null ? 1 : disc.flat + DISC_MOAT_PX / disc.outer
  let lastX = Number.NaN
  let lastY = Number.NaN
  for (let k = 0; k < ORBIT_SAMPLES; k++) {
    const ax = orbit.x[k] * ppw
    const ay = orbit.y[k] * ppw
    const bx = orbit.x[k + 1] * ppw
    const by = orbit.y[k + 1] * ppw
    if (Math.max(ax, bx) + ox < 0 || Math.max(ay, by) + oy < 0 || Math.min(ax, bx) + ox > fb.width || Math.min(ay, by) + oy > fb.height) {
      continue
    }
    const behind = at - orbit.bearing[k]
    const bright = 1 - (behind - TAU * Math.floor(behind / TAU)) / trail
    const steep = Math.abs(by - ay) > Math.abs(bx - ax)
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(bx - ax), Math.abs(by - ay))))
    for (let i = 0; i < steps; i++) {
      const x = Math.round(ax + ((bx - ax) * i) / steps)
      const y = Math.round(ay + ((by - ay) * i) / steps)
      if (x === lastX && y === lastY) {
        continue
      }
      lastX = x
      lastY = y
      const dx = x + 0.5 - now.dx * ppw
      const dy = y + 0.5 - now.dy * ppw
      if (Math.hypot(dx, dy) < clear || Math.hypot(dx * cos + dy * sin, (dy * cos - dx * sin) / deep) < moat) {
        continue
      }
      if (bright > 0) {
        groundPut(fb, ox + x, oy + y, bright > TRAIL_HOT ? TRAIL_HOT_INK : bright > TRAIL_WHOLE || bright > bayer(ox + x, oy + y) ? TRAIL_INK : ORBIT_INK, alpha)
      } else if ((((steep ? y : x) + p.index) & 1) === 0) {
        groundPut(fb, ox + x, oy + y, ORBIT_INK, alpha)
      }
    }
  }
}
