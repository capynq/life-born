import { ValueNoise3 } from '../../surface/noise'
import { BELTS, CLOUD_RELIEF, FRONT_BASE, FRONT_FREQ, FRONT_GAIN, FRONT_OCTAVES, FRONT_TALL, LOW, LOWS, STORM, STORMS, WARP, WARP_FREQ, WARP_OCTAVES } from './cloud.constants'
import { TAU, unit, type GroundGrid, type GroundMaker } from './groundGrid'
import { NoiseField, type RowDirs } from './noiseField'

/* A low the fronts are wound up round: its heart as a direction, the cosine of its reach, its reach, which way and how far it winds, how much cloud its arms add and how wide its clear eye is. */
export interface Low {
  x: number
  y: number
  z: number
  within: number
  r: number
  turn: number
  arm: number
  eye: number
}

export function lowsOf(seed: number): Low[] {
  return Array.from({ length: LOWS }, (_, k) => {
    const kind = k < STORMS ? STORM : LOW
    const side = k % 2 === 0 ? 1 : -1
    const lat = side * (kind.from + kind.span * unit(seed ^ 0x91, k))
    const lon = unit(seed ^ 0x92, k) * TAU
    const r = kind.r + kind.moreR * unit(seed ^ 0x93, k)
    return { x: Math.cos(lat) * Math.cos(lon), y: Math.sin(lat), z: Math.cos(lat) * Math.sin(lon), within: Math.cos(r), r, turn: side * kind.turn, arm: kind.arm, eye: kind.eye }
  })
}

/* Turns a point about the hearts of the lows it is in, the more the nearer it is, and leaves it in `out`. */
function wind(lows: readonly Low[], out: Float64Array): void {
  for (const low of lows) {
    const x = out[0]
    const y = out[1]
    const z = out[2]
    const dot = x * low.x + y * low.y + z * low.z
    if (dot <= low.within) {
      continue
    }
    const near = 1 - Math.acos(Math.min(1, dot)) / low.r
    const angle = low.turn * near * near
    const c = Math.cos(angle)
    const s = Math.sin(angle)
    const along = dot * (1 - c)
    out[0] = x * c + (low.y * z - low.z * y) * s + low.x * along
    out[1] = y * c + (low.z * x - low.x * z) * s + low.y * along
    out[2] = z * c + (low.x * y - low.y * x) * s + low.z * along
  }
}

/* The cloud the arms of the lows add at a point; well below nothing in an eye. */
function armsAt(lows: readonly Low[], x: number, y: number, z: number): number {
  let arm = 0
  for (const low of lows) {
    const dot = x * low.x + y * low.y + z * low.z
    if (dot > low.within) {
      const d = Math.acos(Math.min(1, dot)) / low.r
      if (d < low.eye) {
        return -1
      }
      arm = Math.max(arm, low.arm * (1 - d))
    }
  }
  return arm
}

function beltAt(lat: number): number {
  return BELTS.reduce((sum, b) => sum + b.more * Math.exp(-(((lat - b.lat) / b.wide) ** 2)), 0)
}

/* The clouds of a world with open skies (LB-134): fronts and broken cloud, belts of weather, and storms that wind them up. The feature byte is how thick the cloud is, whatever the ground below; what shows of it is cut by the climate as it passes (cloudCut.ts). */
export function cloudGround(seed: number): GroundMaker {
  const noise = new ValueNoise3(seed ^ 0x3c6e)
  const lows = lowsOf(seed)
  const bend = (out: Float64Array): void => wind(lows, out)
  const along = new NoiseField({ noise, freq: WARP_FREQ, octaves: WARP_OCTAVES, at: [4, 0, 0], bend })
  const across = new NoiseField({ noise, freq: WARP_FREQ, octaves: WARP_OCTAVES, at: [0, 7, 0], bend })
  const front = new NoiseField({ noise, freq: FRONT_FREQ, octaves: FRONT_OCTAVES, tall: FRONT_TALL, bend, warp: { by: [along, across, null], amount: WARP } })
  return {
    fields: [along, across, front],
    relief: CLOUD_RELIEF,
    row(g: GroundGrid, r: number, dirs: RowDirs): void {
      const at = r * g.width
      const belt = beltAt(Math.abs(dirs.lat))
      for (let c = 0; c < g.width; c++) {
        const v = 0.5 + (front.data[at + c] + belt + armsAt(lows, dirs.x[c], dirs.y, dirs.z[c]) - FRONT_BASE) * FRONT_GAIN
        const h = v < 0 ? 0 : v > 1 ? 1 : v
        g.h[at + c] = h
        g.feature[at + c] = h * 255
      }
    },
  }
}
