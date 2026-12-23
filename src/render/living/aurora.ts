import { BAYER4 } from '../dither'
import { TAU, unit } from '../relief/groundGrid'
import { FROM_R, POLAR, POLAR_INKS, POLAR_LIGHT, SALT, WIND } from './living.constants'
import { newSpot, spotInto, underRing, type LivingFrame } from './livingFrame'

export type Breath = keyof typeof POLAR_INKS

const pole = newSpot()

const SAMPLES = 24

/* A pole of the world's field, which stands a little off the pole of its spin. */
function poleInto(s: LivingFrame['s'], seed: number, side: 1 | -1): typeof pole {
  const lon = unit(seed, SALT.pole) * TAU
  const off = POLAR.offFrom + POLAR.offMore * unit(seed, SALT.pole + 1)
  return spotInto(pole, s, side > 0 ? lon : lon + Math.PI, side * (Math.PI / 2 - off))
}

/* How high the curtain hangs at an angle round its pole, 0 to 1: a few slow swells that wander. */
export function curtainAt(seed: number, angle: number, seconds: number): number {
  const a = unit(seed, SALT.curtain) * TAU
  const swell = Math.sin(2 * angle + a + seconds * 0.05) + Math.sin(3 * angle - 1.7 * a - seconds * 0.083) + 0.6 * Math.sin(7 * angle + 2 * Math.sin(2 * angle + seconds * 0.11) + seconds * 0.17)
  return Math.min(1, Math.max(0, 0.5 + 0.23 * swell))
}

/* The rays in it: fine upright streaks that drift along the curtain, 0 to 1. */
function rayAt(angle: number, seconds: number): number {
  return 0.5 + 0.25 * Math.sin(41 * angle + seconds * 0.5 + 3 * Math.sin(5 * angle)) + 0.25 * Math.sin(67 * angle - seconds * 0.37 + 2 * Math.sin(3 * angle))
}

/* Whether any of the curtain is in view by night. */
export function auroraSeen(f: LivingFrame, seed: number, strength: number): boolean {
  const { s } = f
  const power = Math.min(1, strength * (1 + WIND.flare * f.flare))
  if (power < POLAR.least || s.R < FROM_R.aurora) {
    return false
  }
  const reach = POLAR.reach + POLAR.wider * power
  const cr = Math.cos(reach)
  const sr = Math.sin(reach)
  return ([1, -1] as const).some((side) => {
    const { u, v, z, eu, ev, ez, nu, nv, nz } = poleInto(s, seed, side)
    for (let k = 0; k < SAMPLES; k++) {
      const ca = Math.cos((k / SAMPLES) * TAU) * sr
      const sa = Math.sin((k / SAMPLES) * TAU) * sr
      const pz = z * cr + ez * ca + nz * sa
      if (pz > -0.45 && (u * cr + eu * ca + nu * sa) * s.lx + (v * cr + ev * ca + nv * sa) * s.ly + pz * s.lz < POLAR.dusk) {
        return true
      }
    }
    return false
  })
}

/* Polar lights: a curtain of light on an oval about each pole of the world's field, as high as its star blows, seen by night and against the dark past the limb. Drawn ray by ray, thin toward the top. */
export function drawAurora(f: LivingFrame, seed: number, strength: number, breath: Breath): void {
  const { s, fb, buf, half, halfY, ix, iy, seconds } = f
  const { R, lx, ly, lz } = s
  const power = Math.min(1, strength * (1 + WIND.flare * f.flare))
  if (power < POLAR.least) {
    return
  }
  const [hem, middle, top] = POLAR_INKS[breath]
  const [red, green, blue] = POLAR_LIGHT[breath]
  const reach = POLAR.reach + POLAR.wider * power
  const midCos = Math.cos(reach)
  const midSin = Math.sin(reach)
  const rays = Math.ceil(TAU * Math.sin(reach) * R * POLAR.perPx)
  for (const side of [1, -1] as const) {
    poleInto(s, seed, side)
    if (pole.z < -Math.sin(reach + 0.35)) {
      continue
    }
    const { u: pu, v: pv, z: pz, eu, ev, ez, nu, nv, nz } = pole
    for (let k = 0; k < rays; k++) {
      const angle = (k / rays) * TAU
      const cos = Math.cos(angle)
      const sin = Math.sin(angle)
      /* Most rays are behind the globe or by day: told from the plain oval, before its folds are worked out. */
      const nearZ = pz * midCos + (ez * cos + nz * sin) * midSin
      if (nearZ < -0.45 || (pu * midCos + (eu * cos + nu * sin) * midSin) * lx + (pv * midCos + (ev * cos + nv * sin) * midSin) * ly + nearZ * lz > POLAR.dusk + 0.06) {
        continue
      }
      const hang = curtainAt(seed + side, angle, seconds)
      const colat = reach + POLAR.folds * Math.sin(5 * angle + seconds * 0.07 + seed) + POLAR.folds * 0.5 * Math.sin(13 * angle - seconds * 0.12)
      const sr = Math.sin(colat)
      const cr = Math.cos(colat)
      const ca = cos * sr
      const sa = sin * sr
      const u = pu * cr + eu * ca + nu * sa
      const v = pv * cr + ev * ca + nv * sa
      const z = pz * cr + ez * ca + nz * sa
      const lit = u * lx + v * ly + z * lz
      const night = Math.min(1, (POLAR.dusk - lit) / (POLAR.dusk - POLAR.full))
      if (night <= 0 || z < -0.45) {
        continue
      }
      const high = (POLAR.high + POLAR.higher * power * hang) * R
      const tall = Math.max(1, Math.abs(u) > Math.abs(v) ? high * Math.abs(u) : high * Math.abs(v))
      const steps = Math.ceil(tall)
      /* Seen from above on a small globe a curtain is a thread: it is thinned, so it never draws a hard line. */
      const bright = power * (0.2 + 0.8 * hang) * (0.4 + 0.6 * rayAt(angle, seconds)) * night * (z > 0 && tall < POLAR.thread ? 0.35 + (0.65 * tall) / POLAR.thread : 1)
      if (bright < POLAR.unseen) {
        continue
      }
      for (let j = 0; j < steps; j++) {
        const t = j / steps
        const out = R + 0.5 + t * high
        const px = Math.floor(half + u * out)
        const py = Math.floor(halfY - v * out)
        const x = ix + px
        const y = iy + py
        if (x < 0 || y < 0 || x >= fb.width || y >= fb.height) {
          continue
        }
        const dx = px + 0.5 - half
        const dy = py + 0.5 - halfY
        const inside = dx * dx + dy * dy < R * R
        if (z < 0 && inside) {
          continue
        }
        const bayer = BAYER4[((y & 3) << 2) | (x & 3)]
        const covered = px >= 0 && py >= 0 && px < buf.size && py < buf.size && buf.cover[py * buf.stride + px] !== 0
        if (inside ? s.ringOn && underRing(s, u, v, z, bayer) : covered && s.ringOn) {
          continue
        }
        const here = bright * (1 - 0.75 * t)
        if (here < POLAR.unseen) {
          break
        }
        const o = y * fb.width + x
        const step = Math.min(3, Math.floor(here * POLAR.gain * 4 + bayer) - 1)
        const up = t + 0.16 * bayer
        const inks = up < POLAR.lowTo ? hem : up < POLAR.midTo ? middle : top
        /* The faintest step of the upper parts is as dark as the sky: it is left out, so no dark fringe hangs over the world. */
        if (step >= (inks === hem ? 0 : 1)) {
          fb.pixels[o] = inks[step]
        }
        /* Rays that fall on one pixel do not add up: a curtain seen along its edge is no brighter. */
        const glow = here * POLAR.glow
        const e = o * 3
        fb.emissive[e] = Math.max(fb.emissive[e], red * glow)
        fb.emissive[e + 1] = Math.max(fb.emissive[e + 1], green * glow)
        fb.emissive[e + 2] = Math.max(fb.emissive[e + 2], blue * glow)
      }
    }
  }
}
