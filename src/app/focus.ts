import type { CloseBody } from '../render/closeup'
import type { SunIndex } from '../systems/pairStars'
import type { ProbeSample, ProbeStats } from '../render/followProbe'

export type Focus =
  /* A star; one star of a pair (`sun`); or a pair as a whole, whose close-up is of `lead` (LB-137). */
  | { kind: 'star'; id: number; sun?: SunIndex; lead?: SunIndex }
  | { kind: 'body'; body: CloseBody }
  | { kind: 'galaxy'; uid: number }
  | { kind: 'place'; x: number; y: number; scale: number }

export interface FlightJob {
  from: Focus | null
  to: Focus
  zoom: number
  arrive: 'follow' | 'close' | 'family' | 'return' | 'place' | 'ride'
  swap: CloseBody | null
  mark?: boolean
  pivot?: boolean
}

export interface SelectionSnapshot {
  star: number | null
  planet: string | null
  following: boolean
  galaxy: number | null
}

export interface PlanetSel {
  index: number
  name: string
  moon: number | null
  /* LB-129: the row key of the impactor selected in place of the planet; index is its target's slot. */
  comet?: number
}

export interface FollowProbe {
  wanted: number
  mode: 'star' | 'planet' | 'galaxy'
  from: number
  samples: ProbeSample[]
  resolve: (stats: ProbeStats) => void
}

export const bodyKey = (b: CloseBody): string => (b.comet !== undefined ? `c${b.starId}:${b.planetIndex}:${b.comet}` : b.moonIndex === null ? `p${b.starId}:${b.planetIndex}${b.sun === undefined ? '' : `:s${b.sun}`}` : `m${b.starId}:${b.planetIndex}:${b.moonIndex}`)

export const focusKeyOf = (f: Focus): string => (f.kind === 'star' ? `s${f.id}${f.sun !== undefined ? `:${f.sun}` : f.lead === undefined ? '' : `~${f.lead}`}` : f.kind === 'body' ? bodyKey(f.body) : f.kind === 'galaxy' ? `g${f.uid}` : 'place')

export const sameBody = (a: CloseBody, b: CloseBody): boolean => a.starId === b.starId && a.planetIndex === b.planetIndex && a.moonIndex === b.moonIndex && a.comet === b.comet && a.sun === b.sun

/* A star of the pair `id`, or a world of its, once the body `to` stands for that pair. With `planet` only that world of the star `id` goes on, alone, as the body `to`. */
export function heirBody(b: CloseBody, id: number, to: number, planet?: number): CloseBody {
  if (b.starId !== id || (planet !== undefined && b.planetIndex !== planet)) {
    return b
  }
  if (planet !== undefined) {
    return { starId: to, planetIndex: null, moonIndex: null }
  }
  return b.planetIndex === null ? { starId: to, planetIndex: null, moonIndex: null } : to === id ? b : { ...b, starId: to }
}

/* The focus on a star of the pair `id`, or on that pair, once the pair is gone and the body `to` stands for it. */
export function heirOf(f: Focus, id: number, to: number, planet?: number): Focus {
  if (f.kind === 'star') {
    return planet === undefined && f.id === id && (f.sun !== undefined || f.lead !== undefined || to !== id) ? { kind: 'star', id: to } : f
  }
  const body = f.kind === 'body' ? heirBody(f.body, id, to, planet) : null
  return f.kind !== 'body' || body === null || body === f.body ? f : { kind: 'body', body }
}
