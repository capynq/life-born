import type { SimEvent } from '../engine/events'
import type { TidalFields } from '../features/binaries'
import { isDisruption } from '../systems/pairDisplay'
import { DEATH_S } from './death.constants'
import { deathSeed, shapeOfEnd } from './deathShape'
import type { DeathEffect } from './deathStore'
import { NOVA_MAX_WORLD, shellSeed } from './shells'

export type NebulaRamp = 'magenta' | 'warm' | 'cool'

export const EFFECT_CAP = 32

export const EFFECT_TYPE_CAP = 6

export const FAST_EFFECT_SPEED = 16

const NOVA_S = 20

const FLARE_S = 0.6

const FAST_S = 0.6

export const MEMORY_S = DEATH_S

export type Effect =
  | { kind: 'shockwave'; x: number; y: number; born: number; duration: number; maxRadius: number; color: number }
  | { kind: 'flash'; x: number; y: number; born: number; duration: number; radius: number; color: number }
  | {
      kind: 'nebula'
      x: number
      y: number
      born: number
      duration: number
      radius: number
      ramp: NebulaRamp
      seed: number
    }
  | { kind: 'nova'; x: number; y: number; born: number; duration: number; shellWorld: number; seed?: number }
  | { kind: 'nursery'; x: number; y: number; born: number; duration: number }
  | DeathEffect
  | { kind: 'disruption'; x: number; y: number; born: number; duration: number }

export interface EffectContext {
  fast: boolean
  holeMass?: number | undefined
  clouds?: boolean
}

const NORMAL_EFFECTS: EffectContext = { fast: false }

export const LIMITED_KINDS: ReadonlySet<Effect['kind']> = new Set<Effect['kind']>(['nova', 'disruption'])

export function progressOf(e: Effect, time: number): number {
  if (e.duration <= 0) {
    return 1
  }
  const p = (time - e.born) / e.duration
  return p < 0 ? 0 : p > 1 ? 1 : p
}

export function effectsFor(event: SimEvent, born: number, context: EffectContext = NORMAL_EFFECTS): Effect[] {
  if (event.type === 'nova') {
    return [
      {
        kind: 'nova',
        x: event.x,
        y: event.y,
        born,
        duration: context.fast ? FAST_S : NOVA_S,
        shellWorld: context.fast ? 0 : NOVA_MAX_WORLD,
        seed: shellSeed(event.id, event.time),
      },
    ]
  }
  if (event.type === 'typeIa') {
    /* It leaves no body, but the star beside it keeps the pair's id and its course, and the cloud goes along at its distance. */
    return [{ kind: 'death', x: event.x, y: event.y, born, duration: DEATH_S, shape: 'ia', seed: deathSeed(event.id), mass: event.core, bodyId: event.id, beside: true, fast: context.fast }]
  }
  if (event.type === 'blackHoleCapture') {
    const tidal = (event as Partial<TidalFields> & typeof event).tidal
    if (!isDisruption(tidal, context.holeMass)) {
      return []
    }
    return [
      {
        kind: 'disruption',
        x: event.x,
        y: event.y,
        born,
        duration: FLARE_S,
      },
    ]
  }
  if (event.type === 'starBorn') {
    return context.clouds === true ? [{ kind: 'nursery', x: event.x, y: event.y, born, duration: MEMORY_S }] : []
  }
  if (event.type === 'starDied') {
    const seed = deathSeed(event.remnantId)
    return [
      { kind: 'death', x: event.x, y: event.y, born, duration: DEATH_S, shape: shapeOfEnd(event.end, seed), seed, mass: event.mass, bodyId: event.remnantId, was: event.id, fast: context.fast },
    ]
  }
  return []
}
