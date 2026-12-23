import { BAYER4 } from '../dither'
import { TAU } from '../globeLight'
import { CLOUD_STEPS } from '../relief/cloud.constants'
import { ramp01 } from '../relief/groundGrid'
import { DUSK_FROM } from '../relief/reliefShade.constants'
import { EYE_INK, FORM, STORM_LIGHT, STORM_NIGHT, TURN_S } from './living.constants'
import { facePixel, newSpot, spotInto, type LivingFrame } from './livingFrame'
import type { SeaStorm } from './seaStorms'
import type { StormForm } from './stormForm'

const spot = newSpot()
const { size: N } = FORM

/* A storm on the globe: its arms wind round its eye with its age, wear away from the outside as it weakens, and are lit as the clouds about it are. Between the arms near the middle lies lower, darker cloud; the eye is open sea. */
export function drawSeaStorm(f: LivingFrame, storm: SeaStorm, form: StormForm): void {
  const { s, fb, half, halfY } = f
  const { R, lx, ly, lz } = s
  const ramp = f.look.sky?.ramp
  spotInto(spot, s, storm.lon, storm.lat)
  if (ramp === undefined || spot.z < -storm.r) {
    return
  }
  const { u: cu, v: cv, eu, ev, ez, nu, nv, nz, z: cz } = spot
  /* A storm turns to the left above the equator, seen with the world's turning toward the right; below it, its form is seen in a mirror. Longitudes grow to the left. */
  const side = storm.lat < 0 ? -1 : 1
  const turn = -(storm.age / TURN_S) * TAU
  const co = Math.cos(turn)
  const si = Math.sin(turn)
  const east = -(lx * eu + ly * ev + lz * ez)
  const north = (lx * nu + ly * nv + lz * nz) * side
  const sunX = east * co - north * si
  const sunY = east * si + north * co
  const reach = storm.r * R
  const scale = 1 / storm.r
  const wear = (1 - storm.power) * FORM.wear
  const midX = Math.round(half + cu * R - 0.5)
  const midY = Math.round(halfY - cv * R - 0.5)
  const x0 = Math.floor(half + cu * R - reach)
  const x1 = Math.ceil(half + cu * R + reach)
  const y0 = Math.floor(halfY - cv * R - reach)
  const y1 = Math.ceil(halfY - cv * R + reach)
  const { thick, right, up } = form
  for (let py = y0; py <= y1; py++) {
    const v = (halfY - py - 0.5) / R
    for (let px = x0; px <= x1; px++) {
      const u = (px + 0.5 - half) / R
      const d2 = u * u + v * v
      if (d2 >= 1) {
        continue
      }
      const z = Math.sqrt(1 - d2)
      const a = -(u * eu + v * ev + z * ez) * scale
      const b = (u * nu + v * nv + z * nz) * scale * side
      const r2 = a * a + b * b
      if (r2 >= 1 || u * cu + v * cv + z * cz <= 0) {
        continue
      }
      const col = ((a * co - b * si + 1) * 0.5 * N) | 0
      const row = ((1 - a * si - b * co) * 0.5 * N) | 0
      const at = row * N + col
      const bayer = BAYER4[(((py - midY) & 3) << 2) | ((px - midX) & 3)]
      const t = thick[at] / 255
      const over = t - wear
      const cloudy = over > FORM.edge * bayer + 0.12
      const eye = r2 < FORM.eye * FORM.eye
      const low = !cloudy && !eye && r2 < STORM_LIGHT.lowTo * STORM_LIGHT.lowTo * storm.power && bayer < 0.9
      if (!cloudy && !low && !(eye && storm.power > 0.6)) {
        continue
      }
      const o = facePixel(f, px, py, u, v, z)
      if (o < 0) {
        continue
      }
      const lit = u * lx + v * ly + z * lz
      if (eye && !cloudy) {
        fb.pixels[o] = lit > 0 ? EYE_INK : STORM_NIGHT.thin
        continue
      }
      if (lit <= DUSK_FROM) {
        fb.pixels[o] = t > STORM_NIGHT.from + 0.2 * bayer ? STORM_NIGHT.thick : STORM_NIGHT.thin
        continue
      }
      const lean = ((right[at] * sunX + up[at] * sunY) / 127) * STORM_LIGHT.lean
      const light = STORM_LIGHT.least + STORM_LIGHT.sun * Math.max(0, lit) - lean * ramp01(DUSK_FROM, 0.2, lit) + (t - 0.4) * STORM_LIGHT.thick - (low ? STORM_LIGHT.low : 0)
      const step = (light * CLOUD_STEPS + STORM_LIGHT.dither * (1 - bayer)) | 0
      const least = lit > 0 ? 1 : 0
      fb.pixels[o] = ramp[step < least ? least : step > CLOUD_STEPS ? CLOUD_STEPS : step]
    }
  }
}
