import { fieldsOf } from './lifePaint'
import { isCloudWorld, type MorphPlan, type MorphSide } from './morphPlan'
import { MORPH_STEPS } from './morph'
import { TERRAIN } from './terrain'
import type { Climate, Surface } from './types'

/* The two sides of a mixed picture, the one that holds `most` of it, and which of its cells show side B's ground (LB-134). A cell that looks the same on both sides turns too when the ground under it differs, in the patches the life paint grows by. */
export interface MorphMix {
  a: MorphSide
  b: MorphSide
  most: MorphSide
  toB: Uint8Array
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

function lerpField(a: Float32Array, b: Float32Array, t: number): Float32Array {
  const out = new Float32Array(b.length)
  for (let i = 0; i < out.length; i++) {
    out[i] = a[i] + (b[i] - a[i]) * t
  }
  return out
}

/* Whether two sides stand on one ground: the same kind of world, heights and craters. */
function sameGround(a: Surface, b: Surface): boolean {
  return (a.kind ?? a.cls) === (b.kind ?? b.cls) && a.seaLevel === b.seaLevel && a.craters?.count === b.craters?.count && (a.height === b.height || a.height.every((h, cell) => h === b.height[cell]))
}

/* The world part way through a change, at `step` of MORPH_STEPS: each cell shows side B once the change has passed its order, with its own side's shade, river, lake and height; rain, warmth and the hot glow blend, so clouds thin or gather and a scorched world reddens as the cells turn. What a world has once (its air rim, a pale sky, its rings and class) is the side that holds most of the picture, except that a cloud deck's banded spin waits for the change to end. Step 0 paints exactly side A and step MORPH_STEPS side B. */
export function mixAt(plan: MorphPlan, a: MorphSide, b: MorphSide, step: number): MorphSide {
  const t = Math.min(1, Math.max(0, step / MORPH_STEPS))
  const n = plan.order.length
  const order = plan.order
  const shade = new Uint8Array(n)
  const plain = new Uint8Array(n)
  const biome = new Uint8Array(n)
  const river = new Uint8Array(n)
  const lake = new Uint8Array(n)
  const terrain = new Uint8Array(n)
  const height = new Float32Array(n)
  const ca = a.climate
  const cb = b.climate
  const ground = new Uint8Array(n)
  const patch = sameGround(a.surface, b.surface) ? null : fieldsOf(b.surface).bloom
  for (let cell = 0; cell < n; cell++) {
    const toB = order[cell] < t
    ground[cell] = order[cell] >= 0 || patch === null ? (toB ? 1 : 0) : patch[cell] < t || t === 1 ? 1 : 0
    shade[cell] = toB ? plan.codesB[cell] : plan.codesA[cell]
    plain[cell] = toB ? plan.plainB[cell] : plan.plainA[cell]
    biome[cell] = toB ? cb.biome[cell] : ca.biome[cell]
    river[cell] = toB ? cb.river[cell] : ca.river[cell]
    lake[cell] = toB ? cb.lake[cell] : ca.lake[cell]
    const code = toB ? b.surface.terrain[cell] : a.surface.terrain[cell]
    terrain[cell] = code === TERRAIN.scar ? TERRAIN.regolith : code
    height[cell] = toB ? b.surface.height[cell] : a.surface.height[cell]
  }
  const major = t >= 0.5 ? b : a
  const cloudA = isCloudWorld(a.surface)
  const cloudB = isCloudWorld(b.surface)
  const deck = cloudA !== cloudB && t > 0 && t < 1
  const land = cloudA ? b : a
  const cls = deck ? land.surface.cls : major.surface.cls
  const kind = deck ? land.surface.kind : major.surface.kind
  const surface: Surface = {
    ...major.surface,
    cls,
    kind,
    terrain,
    height,
    waterFraction: lerp(a.surface.waterFraction, b.surface.waterFraction, t),
    iceFraction: lerp(a.surface.iceFraction, b.surface.iceFraction, t),
    splash: undefined,
    glow: undefined,
  }
  const climate: Climate = {
    ...major.climate,
    temp: lerpField(ca.temp, cb.temp, t),
    precip: lerpField(ca.precip, cb.precip, t),
    biome,
    river,
    lake,
    shade,
    plain,
    ramp: plan.ramp,
    night: plan.night,
    heat: lerp(ca.heat ?? 0, cb.heat ?? 0, t),
    liquidFraction: lerp(ca.liquidFraction, cb.liquidFraction, t),
    iceFraction: lerp(ca.iceFraction, cb.iceFraction, t),
    mix: { a, b, most: major, toB: ground },
  }
  return { surface, climate }
}
