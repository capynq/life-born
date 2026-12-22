import { hash32 } from '../sim/rng'
import { clamp01, smoothstep } from './bangFx'
import {
  DEATH_S,
  FULL_SHELL_PX,
  LATE_IN_S,
  MIN_SHELL_PX,
  NEBULA_HOLD_S,
  NEBULA_IN_S,
  NEBULA_LIFT,
  NEBULA_SALT,
  NEBULA_SHAPES,
  NEBULA_SPAN,
  PAINTINGS_PER_SHAPE,
  RADIUS_STEPS,
  SHELL_COOL,
  SHELL_FADE_POWER,
  SHELL_HOLD_S,
  SHELL_IN,
  SHELL_LIFT,
  SHELL_SIZE,
  TURN_SALT,
  VARIANT_SALT,
  VEIL,
} from './death.constants'
import { planetaryRadius, REMNANT_MAX_WORLD, sedovRadius } from './shells'

/* What a death leaves shapes its cloud: a filled shell round a neutron star, a hollow lopsided one round a black hole, a round fluffy one with nothing inside where a white dwarf blew up, and four nebulae round a small star's white dwarf. */
export type DeathShape = 'neutron' | 'hole' | 'ia' | 'ring' | 'lobes' | 'hourglass' | 'eye'

export type StarEnd = 'whiteDwarf' | 'neutronStar' | 'blackHole'

/* How one star's painting is laid on the screen: which of the shape's paintings, and its turn and mirror as a 2 x 2 matrix. */
export interface DeathPose {
  painting: number
  cos: number
  sin: number
  mirror: 1 | -1
}

const UINT32 = 4294967296
const TAU = Math.PI * 2

/* The seed is the remnant's id alone, which the event and a reloaded universe's body both carry, so the same star always leaves the same shape. */
export function deathSeed(remnantId: number): number {
  return hash32(remnantId, NEBULA_SALT)
}

export function shapeOfEnd(end: StarEnd, seed: number): DeathShape {
  if (end === 'whiteDwarf') {
    return NEBULA_SHAPES[seed % NEBULA_SHAPES.length]
  }
  return end === 'blackHole' ? 'hole' : 'neutron'
}

export function isBlast(shape: DeathShape): boolean {
  return shape === 'neutron' || shape === 'hole' || shape === 'ia'
}

export function poseOf(seed: number): DeathPose {
  const turn = (TAU * hash32(seed, TURN_SALT)) / UINT32
  const pick = hash32(seed, VARIANT_SALT)
  return { painting: pick % PAINTINGS_PER_SHAPE, cos: Math.cos(turn), sin: Math.sin(turn), mirror: (pick & 0x10000) === 0 ? 1 : -1 }
}

/* The cloud's radius in world units: today's laws, a blast scaled by the mass of the star that died. */
export function deathRadius(shape: DeathShape, mass: number, age: number): number {
  if (!isBlast(shape)) {
    return planetaryRadius(age)
  }
  const size = shape === 'ia' ? SHELL_SIZE.ia : SHELL_SIZE.light + SHELL_SIZE.heavySpan * clamp01((mass - SHELL_SIZE.fromMass) / SHELL_SIZE.massSpan)
  return size * sedovRadius(age, DEATH_S, REMNANT_MAX_WORLD)
}

/* The painting's half span in art pixels, in whole steps so a growing shell or a zoom moves it pixel by pixel and never crawls in between; a small one takes finer steps, or each would be a jump in size. */
export function paintedRadiusPx(shape: DeathShape, worldRadius: number, zoom: number): number {
  const radius = worldRadius * zoom * (isBlast(shape) ? 1 : NEBULA_SPAN)
  const step = RADIUS_STEPS.find((s) => radius < s.below)?.step ?? 1
  return Math.round(radius / step) * step
}

/* How bright the cloud stands at an age: it comes in, holds, and is gone at DEATH_S. A painting that came late fades in over `sinceReady`, in wall time, so it also comes in while the sim stands. */
export function deathLift(shape: DeathShape, age: number, sinceReady = Infinity): number {
  if (age <= 0 || age >= DEATH_S) {
    return 0
  }
  const late = sinceReady < LATE_IN_S ? smoothstep(0, LATE_IN_S, sinceReady) : 1
  if (isBlast(shape)) {
    const left = 1 - Math.max(0, age - SHELL_HOLD_S) / (DEATH_S - SHELL_HOLD_S)
    return SHELL_LIFT * late * smoothstep(SHELL_IN[0], SHELL_IN[1], age) * Math.pow(left, SHELL_FADE_POWER)
  }
  const left = 1 - Math.max(0, age - NEBULA_HOLD_S) / (DEATH_S - NEBULA_HOLD_S)
  return NEBULA_LIFT * late * smoothstep(0, NEBULA_IN_S, age) * left
}

export function deathCool(shape: DeathShape, age: number): number {
  return isBlast(shape) ? clamp01((age - SHELL_COOL[0]) / (SHELL_COOL[1] - SHELL_COOL[0])) : 0
}

/* A cloud too small to read, or one the view is already inside, is drawn weaker down to nothing. */
export function deathVeil(radiusPx: number, halfDiagonal: number): number {
  return smoothstep(MIN_SHELL_PX, FULL_SHELL_PX, radiusPx) * (1 - outgrown(radiusPx, halfDiagonal))
}

/* How far a cloud has swept past the view, 0 to 1. */
export function outgrown(radiusPx: number, halfDiagonal: number): number {
  return smoothstep(VEIL[0] * halfDiagonal, VEIL[1] * halfDiagonal, radiusPx)
}
