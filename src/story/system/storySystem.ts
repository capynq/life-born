import type { PlanetClass } from '../../systems'
import { hash, TAU } from '../base/math'
import { TAKES } from '../station/berth.constants'
import { GROWS } from '../view/whole.constants'
import { gasOf } from './gas'
import { BELT, EDGE, FAR_BELT, MOON, ORBIT, SPIN_SHARE, SUN, WORLD } from './system.constants'
import type { Anchor } from './anchor'
import type { PlanetFacts, StarFacts } from './starFacts'

/* A planet or a moon where the ship flies. Its place and way are moved in place, every step. */
export interface World {
  /* Its number in the system's list. */
  id: number
  /* What it goes round: a planet for a moon, the sun for null. */
  parent: World | null
  /* Its planet in the star's facts, and which moon of it, -1 for the planet itself. */
  planet: number
  moon: number
  cls: PlanetClass
  /* How much hydrogen she can drink there: none where there is ground, less from a mere envelope. */
  gas: number
  r: number
  orbit: number
  at0: number
  rate: number
  /* How far its moons reach from it, and its ring, 0 for none. */
  room: number
  ring: number
  x: number
  y: number
  vx: number
  vy: number
}

export interface Belt {
  kind: 'asteroid' | 'kuiper'
  r: number
  wide: number
  count: number
}

export interface StorySystem {
  facts: StarFacts
  sunR: number
  worlds: World[]
  belts: Belt[]
  /* From here on the emptiness begins, and is whole. */
  edge: number
  deep: number
  /* What she can lie at here. */
  anchors: Anchor[]
}

/* One ring of the system from the sun outward: a planet with its moons, or a belt. */
type Ring = { x: number; room: number; disc: number; reach: number } & ({ planet: number } | { belt: Belt })

export function planetSize(radiusEarth: number): number {
  return Math.min(WORLD.most, Math.max(WORLD.least, WORLD.earth * Math.pow(radiusEarth, WORLD.power)))
}

function moonSize(planetR: number, share: number): number {
  return planetR * Math.min(MOON.most, Math.max(MOON.least, MOON.size * Math.pow(share, MOON.power)))
}

export const pace = (orbit: number): number => ORBIT.rate * Math.pow(ORBIT.rateAt / orbit, 1.5)

/* A planet's moons in their true order, each clear of the last, and all of them of its ring and of whatever may stand by it. */
function moonsOf(facts: PlanetFacts, planet: World): World[] {
  const order = facts.spec.moons.map((moon, k) => ({ moon, k })).sort((a, b) => a.moon.xm - b.moon.xm)
  const out: World[] = []
  let edge = Math.max(planet.r * TAKES, planet.ring + planet.r * MOON.ring)
  for (const { moon, k } of order) {
    const r = moonSize(planet.r, moon.radiusEarth / facts.spec.radiusEarth)
    const orbit = edge + r * (out.length === 0 ? MOON.reach : 1)
    edge = (orbit + r + MOON.gap) * MOON.stretch
    out.push({ id: 0, parent: planet, planet: planet.planet, moon: k, cls: 'barren', gas: 0, r, orbit, at0: moon.m0 + moon.omega, rate: MOON.rate * Math.pow((planet.r * 2) / orbit, 1.5), room: r, ring: 0, x: 0, y: 0, vx: 0, vy: 0 })
    planet.room = orbit + r
  }
  return out
}

/* A planet's own radius, and how far its moons and its ring go, both as the view of the whole system has them. */
export function grown(planet: World, moons: readonly World[]): { disc: number; reach: number } {
  const { worlds, rounds } = GROWS
  const disc = planet.r * worlds
  return { disc, reach: Math.max(disc, planet.ring * worlds, ...moons.map((m) => m.orbit * worlds ** rounds + m.r * worlds)) }
}

/* From one ring to the next: a trip of seconds, and never so short that the moons of one would pass over the other. */
function between(a: Ring, b: Ring): number {
  return Math.max(a.room + b.room + ORBIT.room + ORBIT.wide * Math.min(ORBIT.most, Math.log(b.x / a.x)), a.reach + b.disc, b.reach + a.disc)
}

function planetOf(facts: PlanetFacts, planet: number, ring: number): World {
  const r = planetSize(facts.spec.radiusEarth)
  return { id: 0, parent: null, planet, moon: -1, cls: facts.state.cls, gas: gasOf(facts.spec), r, orbit: 0, at0: facts.angle, rate: 0, room: r * ORBIT.reach, ring: ring * r, x: 0, y: 0, vx: 0, vy: 0 }
}

/* The star's worlds in their true order and kinds, their distances squeezed: from one to the next it is a trip of seconds, and nothing touches. `ringReach` tells how far a planet's ring goes, in its own radii. */
export function storySystemOf(facts: StarFacts, ringReach: (planet: PlanetFacts) => number = () => 0): StorySystem {
  const sunR = SUN.r * Math.min(SUN.most, Math.max(SUN.least, Math.pow(facts.mass / 12, SUN.power)))
  const planets = facts.planets.map((p, k) => planetOf(p, k, ringReach(p)))
  const moons = planets.map((p, k) => moonsOf(facts.planets[k], p))
  const rings: Ring[] = planets.map((p, k) => ({ x: facts.planets[k].spec.x, room: p.room, planet: k, ...grown(p, moons[k]) }))
  const belts: Belt[] = facts.spec.belts.map(({ kind }) => ({ kind, r: 0, ...(kind === 'asteroid' ? { wide: BELT.wide, count: BELT.count } : { wide: FAR_BELT.wide, count: FAR_BELT.count }) }))
  belts.forEach((belt, k) => {
    const { x0, x1 } = facts.spec.belts[k]
    rings.push({ x: (x0 + x1) / 2, room: belt.wide + (belt.kind === 'asteroid' ? BELT.room : FAR_BELT.room), disc: 0, reach: 0, belt })
  })
  rings.sort((a, b) => a.x - b.x)
  let at = 0
  let last: Ring | null = null
  for (const ring of rings) {
    at = last === null ? Math.max(ORBIT.first, sunR * 3.4 + ring.room) : at + between(last, ring)
    if ('belt' in ring) {
      ring.belt.r = at
    } else {
      planets[ring.planet].orbit = at
      planets[ring.planet].rate = pace(at)
    }
    last = ring
  }
  const outer = Math.max(at + (last?.room ?? 0), EDGE.least)
  const worlds = [...planets, ...moons.flat()]
  worlds.forEach((w, id) => {
    w.id = id
  })
  return { facts, sunR, worlds, belts, edge: outer * EDGE.from, deep: outer * EDGE.full, anchors: [] }
}

/* The game's own time for the turning of the worlds and their clouds, `t` seconds after she came. */
export const globeTime = (since: number, t: number): number => since + t * SPIN_SHARE

/* Every world where it is at time `t`: planets first in the list, so a moon finds its planet already moved. */
export function moveWorlds(system: StorySystem, t: number): void {
  for (const w of system.worlds) {
    const a = w.at0 + t * w.rate
    const c = Math.cos(a) * w.orbit
    const s = Math.sin(a) * w.orbit
    w.x = c + (w.parent?.x ?? 0)
    w.y = s + (w.parent?.y ?? 0)
    w.vx = -s * w.rate + (w.parent?.vx ?? 0)
    w.vy = c * w.rate + (w.parent?.vy ?? 0)
  }
  for (const a of system.anchors) {
    a.move(t)
  }
}

export interface Rock {
  r: number
  a: number
  size: number
  shape: number
  spin: number
  rate: number
  icy: boolean
  x: number
  y: number
  /* How far a blow has moved it from its place, and how fast. */
  dx: number
  dy: number
  vx: number
  vy: number
}

export function rocksOf(system: StorySystem): Rock[] {
  return system.belts.flatMap((belt, b) =>
    Array.from({ length: belt.count }, (_, n) => {
      const k = n + b * 1000
      const thick = hash(k, 1) + hash(k, 2) - 1
      return { r: belt.r + thick * belt.wide, a: hash(k, 3) * TAU, size: 1.6 + 11 * Math.pow(hash(k, 4), 5), shape: k, spin: (hash(k, 5) - 0.5) * 0.5, rate: pace(belt.r), icy: belt.kind === 'kuiper', x: 0, y: 0, dx: 0, dy: 0, vx: 0, vy: 0 }
    }),
  )
}
