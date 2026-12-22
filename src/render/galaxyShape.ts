import { hash32 } from '../sim/rng'
import { CLOUDS, DISC_STRENGTH, FORM_SALT, LIFE_LEVELS, CLUMP_LEVELS, HEAVY_LEVELS } from './galaxyForm.constants'

const UINT32 = 4294967296

export const smooth = (from: number, to: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - from) / (to - from)))
  return t * t * (3 - 2 * t)
}
export const mix = (a: number, b: number, t: number): number => a + (b - a) * t
export const unit = (seed: number, i: number): number => hash32(seed >>> 0, i) / UINT32

/* What a galaxy's facts have settled on, in a few steps each, so that its picture is made again only when one of them moves: which way its disc turns (0: a ball, or a ragged cloud), how much gas feeds new stars, how clumpy it is, how heavy, whether its stars are old. */
export interface GalaxyShape {
  hand: -1 | 0 | 1
  life: number
  clump: number
  heavy: number
  old: 0 | 1
}

export type GalaxyKind = 'spiral' | 'barred' | 'elliptical' | 'irregular'

export interface GalaxyArm {
  phase: number
  strength: number
  length: number
}

export interface GalaxyKnot {
  a: number
  b: number
  size: number
  light: number
  pink: boolean
}

/* One galaxy's own drawing: its seed's taste (arms, bar, ring, bulge, tilt) and its shape's numbers. Pure and fixed by the two. */
export interface GalaxySpec {
  key: string
  seed: number
  shape: GalaxyShape
  kind: GalaxyKind
  disc: number
  life: number
  clump: number
  hand: number
  arms: readonly GalaxyArm[]
  armWidth: number
  cotPitch: number
  bar: number
  ring: boolean
  bulge: number
  shells: number
  armsFrom: number
  tilt: number
  angle: number
  nearSide: number
  knots: readonly GalaxyKnot[]
  clouds: readonly { a: number; b: number; size: number }[]
}

/* A galaxy's own taste, from its halo and its universe. */
export function formSeedOf(key: number, worldSeed = 0): number {
  return hash32(hash32(key >>> 0, FORM_SALT), worldSeed >>> 0)
}

const TAU = 2 * Math.PI

/* The line an arm runs along: it trails the spin, so it falls back against the hand as it goes out. */
export function armAngle(spec: Pick<GalaxySpec, 'arms' | 'hand' | 'cotPitch'>, arm: number, r: number): number {
  return spec.arms[arm].phase - spec.hand * spec.cotPitch * Math.log(r / 0.2)
}

export function shapeKey(shape: GalaxyShape): string {
  return `${shape.hand}|${shape.life}|${shape.clump}|${shape.heavy}`
}

export function galaxySpecOf(seed: number, shape: GalaxyShape): GalaxySpec {
  const h = (i: number): number => unit(seed, i)
  const isDisc = shape.hand !== 0
  const life = shape.life / LIFE_LEVELS
  const clump = isDisc ? 0 : shape.clump / CLUMP_LEVELS
  const armCount = h(7) < 0.72 ? 2 : h(7) < 0.88 ? 3 : 4
  const phase = h(4) * TAU
  const cotPitch = 1 / Math.tan((mix(19, 31, h(3)) * Math.PI) / 180)
  const arms: GalaxyArm[] = []
  for (let k = 0; k < armCount; k++) {
    arms.push({ phase: phase + (k / armCount) * TAU + (armCount > 2 ? 0.35 : 0.12) * (h(20 + k) - 0.5), strength: 1 - 0.3 * h(30 + k) * (k % 2), length: 0.86 + 0.16 * h(40 + k) })
  }
  const bar = h(8) < 0.4 ? mix(0.26, 0.36, h(9)) : 0
  const spec: GalaxySpec = {
    key: `${seed}|${shapeKey(shape)}`,
    seed,
    shape,
    kind: isDisc ? (bar > 0 ? 'barred' : 'spiral') : clump > 0 ? 'irregular' : 'elliptical',
    disc: isDisc ? DISC_STRENGTH : 0,
    life,
    clump,
    hand: isDisc ? shape.hand : clump > 0 ? 1 : 0,
    arms,
    armWidth: (armCount === 2 ? 1 : armCount === 3 ? 0.72 : 0.58) * Math.min(1.15, 0.38 * cotPitch),
    cotPitch,
    bar,
    ring: h(10) < 0.35,
    bulge: mix(0.09, 0.17, h(6)) * mix(0.85, 1.25, shape.heavy / HEAVY_LEVELS),
    shells: !isDisc && h(13) < 0.5 ? shape.heavy / HEAVY_LEVELS : 0,
    armsFrom: bar > 0 ? bar : 0.13,
    tilt: mix(0.34, 0.95, h(11)),
    angle: h(12) * Math.PI,
    nearSide: h(15) < 0.5 ? 1 : -1,
    knots: [],
    clouds: Array.from({ length: CLOUDS }, (_, c) => cloudOf(seed, c)),
  }
  return { ...spec, knots: isDisc ? armKnots(spec) : clump > 0 ? cloudKnots(spec) : [] }
}

function cloudOf(seed: number, c: number): { a: number; b: number; size: number } {
  const angle = unit(seed, 600 + c) * TAU
  const r = 0.42 * Math.sqrt(unit(seed, 610 + c))
  return { a: r * Math.cos(angle), b: r * Math.sin(angle) * 0.75, size: 0.13 + 0.1 * unit(seed, 620 + c) }
}

/* Star-forming knots sit in strings on the arms; their number follows the gas, and more gas only adds to them. */
function armKnots(spec: GalaxySpec): GalaxyKnot[] {
  const h = (i: number): number => unit(spec.seed, i)
  const out: GalaxyKnot[] = []
  for (let k = 0; k < Math.round(4 + 26 * spec.life); k++) {
    const r = mix(spec.armsFrom + 0.1, 0.9, Math.pow(h(100 + k), 0.8))
    const angle = armAngle(spec, k % spec.arms.length, r) + (h(200 + k) - 0.5) * 0.3
    out.push({ a: r * Math.cos(angle), b: r * Math.sin(angle), size: 0.012 + 0.02 * h(300 + k), pink: h(400 + k) < 0.42, light: 0.7 + 0.5 * h(500 + k) })
  }
  return out
}

function cloudKnots(spec: GalaxySpec): GalaxyKnot[] {
  const h = (i: number): number => unit(spec.seed, i)
  const out: GalaxyKnot[] = []
  for (let k = 0; k < Math.round(5 + 14 * spec.clump); k++) {
    const cloud = spec.clouds[k % spec.clouds.length]
    const angle = h(100 + k) * TAU
    const r = 0.17 * Math.sqrt(h(200 + k))
    out.push({ a: cloud.a + r * Math.cos(angle), b: cloud.b + r * Math.sin(angle), size: 0.016 + 0.028 * h(300 + k), pink: h(400 + k) < 0.45, light: 0.7 + 0.5 * h(500 + k) })
  }
  return out
}
