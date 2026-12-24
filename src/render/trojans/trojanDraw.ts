import { hash32 } from '../../sim/rng'
import { WORLD_PER_X, drawnOffsetInto, drawnOrbitRadius, orbitGapWorld, type Offset, type PlanetSpec, type SystemSpec } from '../../systems'
import { pairKeepsPlanet, type PairDisplay } from '../../systems/pairDisplay'
import { hasTrojans, trojanSeed } from '../../systems/trojans'
import { TROJANS } from '../../systems/trojans.constants'
import type { Framebuffer } from '../framebuffer'
import { groundPut } from '../groundPut'
import { putRock } from '../systemBelts'
import { BELT_FROM_ALPHA } from '../systemSpace.constants'
import { SWARM_LOOK, SWARM_ROCKS, SWARM_SIZE, SWARM_SPREAD, SWARM_SWAY } from './trojan.constants'

/* The two swarms of rocks on a giant's orbit, a sixth of a turn ahead of it and behind it: dim ground, as a belt is, and always the same for the same giant. */

const TAU = 2 * Math.PI
const UNIT = 1 / 4294967296
const SALT = { along: 1000, along2: 2000, across: 3000, across2: 4000, sway: 5000, size: 6000, shade: 7000 } as const
const SIDES = [1, -1] as const

/* The rocks of one swarm: how far from its middle, away from the giant, how far across the orbit (-1 to 1), where in its sway, its size and ink. */
interface Swarm {
  along: Float32Array
  across: Float32Array
  sway: Float32Array
  size: Uint8Array
  ink: Uint8Array
}

const baked = new WeakMap<PlanetSpec, readonly [Swarm, Swarm]>()
const middle: Offset = { dx: 0, dy: 0 }

function bakeSwarm(seed: number): Swarm {
  const n = SWARM_ROCKS.most
  const out: Swarm = { along: new Float32Array(n), across: new Float32Array(n), sway: new Float32Array(n), size: new Uint8Array(n), ink: new Uint8Array(n) }
  const at = (salt: number, k: number): number => hash32(seed, salt + k) * UNIT
  for (let k = 0; k < n; k++) {
    const along = at(SALT.along, k) + at(SALT.along2, k) - 1
    const reach = along < 0 ? SWARM_SPREAD.near : SWARM_SPREAD.far
    out.along[k] = along * reach
    out.across[k] = (at(SALT.across, k) + at(SALT.across2, k) - 1) * Math.sqrt(1 - Math.abs(along))
    out.sway[k] = at(SALT.sway, k) * TAU
    const big = at(SALT.size, k)
    out.size[k] = big > SWARM_SIZE.three ? 3 : big > SWARM_SIZE.two ? 2 : 1
    const shade = at(SALT.shade, k)
    out.ink[k] = shade > SWARM_SIZE.lit ? SWARM_LOOK.face : shade > SWARM_SIZE.mid ? SWARM_LOOK.lit : SWARM_LOOK.dark
  }
  return out
}

function swarmsOf(planet: PlanetSpec): readonly [Swarm, Swarm] {
  let pair = baked.get(planet)
  if (pair === undefined) {
    const seed = trojanSeed(planet)
    pair = [bakeSwarm(seed), bakeSwarm(hash32(seed, 1))]
    baked.set(planet, pair)
  }
  return pair
}

/* `whole` is the system with the worlds that are not shown, by which the room between two orbits is set. */
export function drawTrojans(fb: Framebuffer, cx: number, cy: number, ppw: number, spec: SystemSpec, whole: SystemSpec, starMass: number, t: number, alpha: number, pair: PairDisplay | null): void {
  if (alpha < BELT_FROM_ALPHA) {
    return
  }
  for (const p of spec.planets) {
    if (!hasTrojans(p, starMass) || (pair !== null && !pairKeepsPlanet(pair, p))) {
      continue
    }
    const wide = drawnOrbitRadius(p.x) * ppw
    const count = Math.round(SWARM_ROCKS.most * Math.min(1, Math.max(SWARM_ROCKS.least / SWARM_ROCKS.most, wide / SWARM_ROCKS.fullPx)))
    const across = Math.min(SWARM_SPREAD.across * wide, SWARM_SPREAD.gapShare * orbitGapWorld(whole, p.index) * ppw)
    const swarms = swarmsOf(p)
    for (const [which, side] of SIDES.entries()) {
      drawnOffsetInto(middle, p.x, p.e, p.omega, p.m0 + side * TROJANS.turn, p.period, t)
      drawSwarm(fb, Math.round(cx), Math.round(cy), ppw, p, swarms[which], side, Math.atan2(middle.dy, middle.dx), count, across, t, alpha)
    }
  }
}

function drawSwarm(fb: Framebuffer, ox: number, oy: number, ppw: number, p: PlanetSpec, swarm: Swarm, side: 1 | -1, at: number, count: number, across: number, t: number, alpha: number): void {
  const swayed = (TAU * t) / (p.period * SWARM_SWAY.turns)
  const oval = p.x * (1 - p.e * p.e)
  for (let k = 0; k < count; k++) {
    const angle = at + side * swarm.along[k] + SWARM_SWAY.most * Math.sin(swayed + swarm.sway[k])
    const r = drawnOrbitRadius(oval / (1 + p.e * Math.cos(angle - p.omega)) / WORLD_PER_X) * ppw + across * swarm.across[k]
    const ux = Math.cos(angle)
    const uy = Math.sin(angle)
    const x = ox + Math.round(ux * r)
    const y = oy + Math.round(uy * r)
    if (swarm.size[k] === 1) {
      groundPut(fb, x, y, swarm.ink[k], alpha)
    } else {
      putRock(fb, x, y, swarm.size[k], k, ux, uy, SWARM_LOOK, alpha)
    }
  }
}
