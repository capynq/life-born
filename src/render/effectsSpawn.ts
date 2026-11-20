import type { SimEvent } from '../engine/events'
import type { TidalFields } from '../features/binaries'
import { hash32 } from '../sim/rng'
import { isDisruption } from '../systems/pairDisplay'
import { C } from './palette'
import { NOVA_MAX_WORLD, REMNANT_MAX_WORLD, shellSeed } from './shells'

export type NebulaRamp = 'magenta' | 'warm' | 'cool'

export const EFFECT_CAP = 32

export const EFFECT_TYPE_CAP = 6

export const FAST_EFFECT_SPEED = 16

export const EFFECT_TIMINGS = {
  burst: 2,
  shell: 3,
  haze: 5,
  jet: 0.6,
} as const

const BURST_PX = 8

const VENT_JET_DURATION = 1.25

const NOVA_S = 20

const TYPE_IA_S = 2.2

const DISRUPT_S = 20

export const FLARE_S = 0.6

const STREAM_S = 3

const FAST_S = 0.6

const ANGLE_SALT = 0x5d1f

export const MEMORY_S = 7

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
  | { kind: 'burst'; x: number; y: number; born: number; duration: number; radius: number; color: number }
  | { kind: 'shell'; x: number; y: number; born: number; duration: number; maxWorld: number; seed?: number }
  | { kind: 'haze'; x: number; y: number; born: number; duration: number; seed?: number }
  | { kind: 'jet'; x: number; y: number; born: number; duration: number; angle: number; holeId: number; vent?: boolean }
  | { kind: 'nova'; x: number; y: number; born: number; duration: number; shellWorld: number; seed?: number }
  | { kind: 'nursery'; x: number; y: number; born: number; duration: number }
  | { kind: 'remnant'; x: number; y: number; born: number; duration: number; seed?: number }
  | { kind: 'planetary'; x: number; y: number; born: number; duration: number; seed?: number }
  | { kind: 'typeIa'; x: number; y: number; born: number; duration: number }
  | { kind: 'disruption'; x: number; y: number; born: number; duration: number; angle: number; streamS: number }

export interface EffectContext {
  fast: boolean
  holeMass?: number | undefined
  capped?: boolean
  clouds?: boolean
}

const NORMAL_EFFECTS: EffectContext = { fast: false }

export const LIMITED_KINDS: ReadonlySet<Effect['kind']> = new Set<Effect['kind']>(['nova', 'typeIa', 'disruption'])

export function progressOf(e: Effect, time: number): number {
  if (e.duration <= 0) {
    return 1
  }
  const p = (time - e.born) / e.duration
  return p < 0 ? 0 : p > 1 ? 1 : p
}

function holeAngle(holeId: number): number {
  return (2 * Math.PI * hash32(holeId, ANGLE_SALT)) / 4294967296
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
    return [{ kind: 'typeIa', x: event.x, y: event.y, born, duration: context.fast ? FAST_S : TYPE_IA_S }]
  }
  if (event.type === 'blackHoleCapture') {
    const tidal = (event as Partial<TidalFields> & typeof event).tidal
    if (!isDisruption(tidal, context.holeMass)) {
      return []
    }
    const angle = (event as Partial<TidalFields> & typeof event).angle ?? holeAngle(event.holeId)
    return [
      {
        kind: 'disruption',
        x: event.x,
        y: event.y,
        born,
        duration: context.fast ? FLARE_S : DISRUPT_S,
        angle,
        streamS: context.fast ? 0 : STREAM_S,
      },
    ]
  }
  if (event.type === 'starBorn') {
    return context.clouds === true ? [{ kind: 'nursery', x: event.x, y: event.y, born, duration: MEMORY_S }] : []
  }
  if (event.type === 'starDied') {
    if (event.supernova) {
      const seed = shellSeed(event.id, event.time)
      const shell: Effect[] = [
        {
          kind: 'burst',
          x: event.x,
          y: event.y,
          born,
          duration: EFFECT_TIMINGS.burst,
          radius: BURST_PX,
          color: C.white,
        },
        { kind: 'shell', x: event.x, y: event.y, born, duration: EFFECT_TIMINGS.shell, maxWorld: REMNANT_MAX_WORLD, seed },
      ]
      if (context.clouds === true) {
        shell.push({ kind: 'remnant', x: event.x, y: event.y, born, duration: MEMORY_S, seed })
      }
      return shell
    }
    if (event.end === 'whiteDwarf') {
      const seed = shellSeed(event.id, event.time)
      const dwarf: Effect[] = [{ kind: 'haze', x: event.x, y: event.y, born, duration: EFFECT_TIMINGS.haze, seed }]
      if (context.clouds === true) {
        dwarf.push({ kind: 'planetary', x: event.x, y: event.y, born, duration: MEMORY_S, seed })
      }
      return dwarf
    }
    return []
  }
  if (event.type === 'blackHoleJet') {
    const vent = context.capped === true
    return [
      {
        kind: 'jet',
        x: event.x,
        y: event.y,
        born,
        duration: vent ? EFFECT_TIMINGS.jet * VENT_JET_DURATION : EFFECT_TIMINGS.jet,
        angle: event.angle,
        holeId: event.id,
        vent,
      },
    ]
  }
  return []
}
