import { CloseGlobe } from './closeGlobe'
import { Framebuffer } from './framebuffer'
import { C, PALETTE_RGB, PALETTE_SIZE } from './palette'
import { MorphSurface } from './morphSlot'
import { type PlanetSpec } from '../systems'
import { heatStepOf, type PlanetLook } from '../surface/look'
import type { MoonSpec, PlanetClass } from '../systems/types'
import { HANDOFF_GLOBE_MIN_PX, orbitSeasonOf } from './closeFrame'
import type { Light } from './closeFrame'

export const RIGS_MAX = 16

export const BUILDS_PER_FRAME = 1

const SAMPLE_SIZE = 32

const SAMPLE_CENTRE = SAMPLE_SIZE / 2

export interface PaletteMix {
  a: number
  b: number
  t: number
  err: number
}

const MIX_REACH_WEIGHT = 0.1

export function meanPaletteMix(pixels: Uint8Array, width: number, cx: number, cy: number, r: number): PaletteMix {
  const reach = Math.ceil(r)
  const rr = r * r
  let sr = 0
  let sg = 0
  let sb = 0
  let n = 0
  for (let y = cy - reach; y <= cy + reach; y++) {
    for (let x = cx - reach; x <= cx + reach; x++) {
      if ((x - cx) ** 2 + (y - cy) ** 2 > rr) {
        continue
      }
      const p = pixels[y * width + x] * 3
      sr += PALETTE_RGB[p]
      sg += PALETTE_RGB[p + 1]
      sb += PALETTE_RGB[p + 2]
      n++
    }
  }
  const best: PaletteMix & { score: number } = { a: C.void, b: C.void, t: 0, err: Number.POSITIVE_INFINITY, score: Number.POSITIVE_INFINITY }
  if (n === 0) {
    return best
  }
  const mr = sr / n
  const mg = sg / n
  const mb = sb / n
  const count = PALETTE_SIZE
  for (let a = 0; a < count; a++) {
    for (let b = a; b < count; b++) {
      const ar = PALETTE_RGB[a * 3]
      const ag = PALETTE_RGB[a * 3 + 1]
      const ab = PALETTE_RGB[a * 3 + 2]
      const vr = PALETTE_RGB[b * 3] - ar
      const vg = PALETTE_RGB[b * 3 + 1] - ag
      const vb = PALETTE_RGB[b * 3 + 2] - ab
      const len2 = vr * vr + vg * vg + vb * vb
      const t = len2 > 0 ? Math.min(1, Math.max(0, ((mr - ar) * vr + (mg - ag) * vg + (mb - ab) * vb) / len2)) : 0
      const err = Math.hypot(ar + t * vr - mr, ag + t * vg - mg, ab + t * vb - mb)
      const reach = (Math.hypot(ar - mr, ag - mg, ab - mb) + Math.hypot(PALETTE_RGB[b * 3] - mr, PALETTE_RGB[b * 3 + 1] - mg, PALETTE_RGB[b * 3 + 2] - mb)) / 2
      const score = err + MIX_REACH_WEIGHT * reach
      if (score < best.score) {
        best.a = a
        best.b = b
        best.t = t
        best.err = err
        best.score = score
      }
    }
  }
  return best
}

const sampleFb = new Framebuffer(SAMPLE_SIZE, SAMPLE_SIZE)

export interface MoonPrep {
  moon: MoonSpec
  parentCls: PlanetClass
  parentSeed: number
  index: number
}

export interface RigPrep {
  planet: PlanetSpec
  cls: PlanetClass
  starSeed: number
  seedIndex: number
  tempK: number
  look?: PlanetLook
  moon?: MoonPrep
}

export class CloseBodyRig {
  readonly slot = new MorphSurface()
  readonly globe = new CloseGlobe()
  private built = false
  private stamp = ''
  discA: number = C.void
  discB: number = C.void
  discT = 0

  get ready(): boolean {
    return this.built
  }

  prepare(prep: RigPrep, light: Light, time: number): boolean {
    const season = orbitSeasonOf(prep.planet.period, prep.planet.m0, time)
    if (prep.moon === undefined) {
      this.slot.select(prep.planet, prep.cls, prep.starSeed, prep.seedIndex, prep.tempK, season, undefined, prep.look)
    } else {
      this.slot.selectMoon(prep.moon.moon, prep.planet, prep.moon.parentCls, prep.moon.parentSeed, prep.moon.index, prep.tempK, season, prep.look)
    }
    const morphing = this.slot.morph !== null
    const stamp = `${this.slot.lookStamp * 8 + heatStepOf(prep.tempK)}|${this.slot.shownClass ?? prep.cls}|${prep.planet.wet ? 1 : 0}${prep.planet.bare === true ? 1 : 0}|${morphing ? this.slot.pictureStamp : -1}`
    if (this.built && stamp === this.stamp) {
      return false
    }
    this.built = true
    this.stamp = stamp
    this.globe.draw(sampleFb, SAMPLE_CENTRE, SAMPLE_CENTRE, HANDOFF_GLOBE_MIN_PX, this.slot, light, time)
    const mix = meanPaletteMix(sampleFb.pixels, SAMPLE_SIZE, SAMPLE_CENTRE, SAMPLE_CENTRE, HANDOFF_GLOBE_MIN_PX)
    this.discA = mix.a
    this.discB = mix.b
    this.discT = mix.t
    return true
  }
}

export class CloseRigs {
  private readonly rigs = new Map<string, CloseBodyRig>()
  private frameBuilds = 0

  beginFrame(): void {
    this.frameBuilds = 0
  }

  acquire(key: string, urgent: boolean, prep: () => RigPrep, light: Light, time: number): CloseBodyRig | null {
    let rig = this.rigs.get(key)
    if (rig === undefined) {
      if (!urgent && this.frameBuilds >= BUILDS_PER_FRAME) {
        return null
      }
      if (this.rigs.size >= RIGS_MAX) {
        const oldest = this.rigs.keys().next().value
        if (oldest !== undefined) {
          this.rigs.delete(oldest)
        }
      }
      rig = new CloseBodyRig()
    } else {
      this.rigs.delete(key)
    }
    this.rigs.set(key, rig)
    if (!rig.ready && !urgent && this.frameBuilds >= BUILDS_PER_FRAME) {
      return null
    }
    if (rig.prepare(prep(), light, time)) {
      this.frameBuilds++
    }
    return rig
  }
}
