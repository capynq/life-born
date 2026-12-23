import { BAYER4 } from '../dither'
import { ValueNoise3 } from '../../surface/noise'
import { PALETTE_RGB, C } from '../palette'
import { TAU, unit } from '../relief/groundGrid'
import { ASH, ASH_DAY, ASH_NIGHT, ASH_STEAM, FOUNTAIN, FOUNTAIN_INKS, SALT, VENT, VENT_INKS } from './living.constants'
import { facePixel, litAt, newSpot, spotInto, type LivingFrame, type Spot } from './livingFrame'
import type { Vent } from './vents'

const spot = newSpot()
const noise = new ValueNoise3(SALT.vent)

/* The fire in the vent: a point by day, and by night a small red light on the ground about it. */
function drawFire(f: LivingFrame, p: Spot, work: number, seconds: number, still: boolean): void {
  const { s, fb } = f
  if (p.z < 0.03) {
    return
  }
  const night = litAt(s, p) < 0
  const beat = still ? 1 : 0.86 + 0.14 * Math.sin(seconds * 1.9)
  const r = Math.max(0.5, (night ? 0.017 : 0.008) * s.R)
  const cx = f.half + p.u * s.R - 0.5
  const cy = f.halfY - p.v * s.R - 0.5
  const ink = C.lava * 3
  for (let py = Math.round(cy - r); py <= Math.round(cy + r); py++) {
    for (let px = Math.round(cx - r); px <= Math.round(cx + r); px++) {
      const d = Math.hypot(px - cx, py - cy) / (r + 0.4)
      const o = d > 1 ? -1 : facePixel(f, px, py, p.u, p.v, p.z)
      if (o < 0) {
        continue
      }
      fb.pixels[o] = VENT_INKS[d < 0.42 ? 0 : d < 0.75 ? 1 : 2]
      const glow = night ? work * beat * VENT.glow * (1 - 0.6 * d) : 0
      fb.emissive[o * 3] += (PALETTE_RGB[ink] / 255) * glow
      fb.emissive[o * 3 + 1] += (PALETTE_RGB[ink + 1] / 255) * glow
      fb.emissive[o * 3 + 2] += (PALETTE_RGB[ink + 2] / 255) * glow
    }
  }
}

/* A plume under air: it climbs, leans over, and the wind draws a trail of ash from it that widens, breaks up and thins away. */
export function drawAsh(f: LivingFrame, vent: Vent, work: number): void {
  const { s, fb, half, halfY, seconds } = f
  const { R } = s
  spotInto(spot, s, vent.lon, vent.lat)
  if (spot.z < -0.2 || work <= 0) {
    return
  }
  const { u: cu, v: cv, z: cz, eu, ev, ez, nu, nv, nz } = spot
  drawFire(f, spot, work, seconds, f.still)
  const long = ASH.long * (0.35 + 0.65 * work)
  const side = ASH.to + ASH.sway + ASH.high
  /* The winds that carry the clouds blow toward the falling longitudes, the way the world turns. */
  const xs = [cu, cu - eu * long]
  const ys = [cv, cv - ev * long]
  const x0 = Math.floor(half + (Math.min(...xs) - side) * R)
  const x1 = Math.ceil(half + (Math.max(...xs) + side) * R)
  const y0 = Math.floor(halfY - (Math.max(...ys) + side) * R)
  const y1 = Math.ceil(halfY - (Math.min(...ys) - side) * R)
  const flow = seconds * ASH.pace
  const phase = unit(vent.key, 5) * TAU
  for (let py = y0; py <= y1; py++) {
    const v = (halfY - py - 0.5) / R
    for (let px = x0; px <= x1; px++) {
      const u = (px + 0.5 - half) / R
      const d2 = u * u + v * v
      if (d2 >= 1) {
        continue
      }
      const z = Math.sqrt(1 - d2)
      const along = -(u * eu + v * ev + z * ez)
      if (along < 0 || along >= long || u * cu + v * cv + z * cz <= 0) {
        continue
      }
      /* The trail stands above the ground it is drawn over: lifted off it toward the viewer's up. */
      const t = along / long
      const lift = ASH.high * Math.min(1, along / 0.05) * work
      const middle = ASH.sway * t * Math.sin(along * 13 - flow * 9 + phase)
      const across = u * nu + v * nv + z * nz - middle - lift * nv * 0.5
      const wide = ASH.from + ASH.to * t ** 0.7
      const off = Math.abs(across) / wide
      if (off >= 1.25) {
        continue
      }
      const lump = noise.fbm((along - flow) * ASH.lumps, across * ASH.lumps * 1.3, phase, 2)
      const thick = (1 - off * off) * (1 - t * t) * ASH.thick * work + ASH.broken * lump - 0.1
      const bayer = BAYER4[((py & 3) << 2) | (px & 3)]
      if (thick <= bayer * 0.9 + 0.05) {
        continue
      }
      const o = facePixel(f, px, py, u, v, z)
      if (o < 0) {
        continue
      }
      const lit = u * s.lx + v * s.ly + z * s.lz
      if (lit <= -0.05) {
        /* By night the ash shows by the towns and the fire it hides, and by the fire's light on its foot. */
        fb.pixels[o] = along < 0.035 ? C.maroon : ASH_NIGHT
        continue
      }
      /* Heaped where it is thick, and lighter on the side turned to the sun. */
      const top = 0.35 + 1.1 * lit + 1.1 * lump + 0.5 * (across / wide) * (s.lx * nu + s.ly * nv + s.lz * nz) + 0.35 * (1 - t) + 0.3 * (1 - bayer)
      fb.pixels[o] = ASH_DAY[Math.min(3, Math.max(0, Math.floor(top * 1.9)))]
      if (t < ASH.steam && lit > 0.1 && thick > 0.9) {
        fb.pixels[o] = ASH_STEAM
      }
    }
  }
}

/* The fountain over an airless world: grains thrown up from the vent that fall back all about it, an umbrella against the dark where the vent is near the limb. */
export function drawFountain(f: LivingFrame, vent: Vent, work: number): void {
  const { s, fb, buf, half, halfY, ix, iy, seconds } = f
  const { R } = s
  spotInto(spot, s, vent.lon, vent.lat)
  if (spot.z < -0.45 || work <= 0) {
    return
  }
  const { u: cu, v: cv, z: cz, eu, ev, ez, nu, nv, nz } = spot
  const grains = Math.min(FOUNTAIN.grains, Math.round(R * FOUNTAIN.perR))
  for (let k = 0; k < grains; k++) {
    const way = unit(vent.key, 10 * k) * TAU
    const lean = Math.sqrt(unit(vent.key, 10 * k + 1)) * FOUNTAIN.spread
    const high = FOUNTAIN.high * work * (0.9 + 0.1 * unit(vent.key, 10 * k + 3))
    const cos = Math.cos(lean)
    const t = ((seconds / FOUNTAIN.flightS + unit(vent.key, 10 * k + 2)) % 1) * cos
    /* All are thrown as hard, so their arcs fill an umbrella with a clear edge. */
    const up = 1 + 4 * high * t * (cos - t)
    const out = 4 * high * Math.sin(lean) * t
    const a = Math.cos(way) * out
    const b = Math.sin(way) * out
    const u = (cu + eu * a + nu * b) * up
    const v = (cv + ev * a + nv * b) * up
    const z = (cz + ez * a + nz * b) * up
    if (z < 0 && u * u + v * v < 1) {
      continue
    }
    const px = Math.floor(half + u * R)
    const py = Math.floor(halfY - v * R)
    const x = ix + px
    const y = iy + py
    if (x < 0 || y < 0 || x >= fb.width || y >= fb.height || (u * u + v * v > 1 && s.ringOn && buf.cover[py * buf.stride + px] !== 0)) {
      continue
    }
    const inks = u * s.lx + v * s.ly + z * s.lz > 0 ? FOUNTAIN_INKS.day : FOUNTAIN_INKS.night
    fb.pixels[y * fb.width + x] = t < 0.05 ? C.starDeepRed : inks[Math.min(2, Math.floor(1.9 * out / FOUNTAIN.high / work * 0.7 + 0.6 * unit(vent.key, 10 * k + 4)))]
  }
  drawFire(f, spot, work, seconds, f.still)
}
