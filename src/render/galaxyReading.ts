import type { Galaxy } from '../galaxies/trackerTypes'
import type { HaloRow } from '../galaxies/haloRows'
import { MIN_MEMBERS } from '../galaxies/cluster'
import { nearImage } from './period'
import { COMPANION_MASS, DWARF_REACH, DWARF_STARS, HALO_REACH, READ, TIDE } from './galaxyForm.constants'
import { smooth } from './galaxyShape'

/* What a galaxy's stars, gas and hole say at one moment: how one-way its stars turn (signed by the way), its gas and clumpiness, how old and how heavy it is, the shape and lie of a ball, and what its central hole does. */
export interface GalaxyReading {
  spin: number
  life: number
  clump: number
  age: number
  heavy: number
  omega: number
  xx: number
  yy: number
  xy: number
  feed: number
  jet: boolean
  axis: number
}

/* One thing to paint: a tracked galaxy, or a second halo inside one (two galaxies that meet are still tracked as one). */
export interface GalaxyBody {
  /* The halo's uid, or for a galaxy without one minus its own uid less one. */
  key: number
  /* The number its seed is made from. */
  seedOf: number
  uid: number
  main: boolean
  x: number
  y: number
  r: number
  mass: number
  hole: number
  galaxy: Galaxy
}

/* The bodies to paint for the page's galaxies: each at its halo's middle and size, which hold still while its members come and go. */
export function galaxyBodies(galaxies: readonly Galaxy[], halos: readonly HaloRow[], period: number): GalaxyBody[] {
  const out: GalaxyBody[] = []
  const shown = galaxies.filter((g) => g.count >= MIN_MEMBERS && g.established !== false)
  const taken = new Set(shown.map((g) => g.key))
  const byKey = new Map(halos.map((h) => [h.uid, h]))
  for (const galaxy of shown) {
    const halo = galaxy.key === undefined ? undefined : byKey.get(galaxy.key)
    if (halo === undefined) {
      const key = galaxy.key ?? -galaxy.uid - 1
      out.push({ key, seedOf: galaxy.key ?? galaxy.anchorId, uid: galaxy.uid, main: true, x: galaxy.cx, y: galaxy.cy, r: DWARF_REACH * Math.sqrt(galaxy.count / DWARF_STARS), mass: galaxy.stellarMass, hole: -1, galaxy })
      continue
    }
    const main = bodyOf(halo, galaxy, true, period)
    out.push(main)
    for (const other of halos) {
      if (other.stellarMass < COMPANION_MASS || taken.has(other.uid)) {
        continue
      }
      const body = bodyOf(other, galaxy, false, period)
      if (Math.hypot(body.x - main.x, body.y - main.y) < TIDE.far * (main.r + body.r)) {
        taken.add(other.uid)
        out.push(body)
      }
    }
  }
  return out
}

function bodyOf(h: HaloRow, galaxy: Galaxy, main: boolean, period: number): GalaxyBody {
  return { key: h.uid, seedOf: h.uid, uid: galaxy.uid, main, x: nearImage(h.x, galaxy.cx, period), y: nearImage(h.y, galaxy.cy, period), r: h.rt * HALO_REACH, mass: h.stellarMass, hole: h.centralHoleId, galaxy }
}

/* What the tracker alone says of a galaxy, until its stars have been read (and on lab pages, which do not read them). */
export function trackedReading(g: Galaxy): GalaxyReading {
  const [slow, fast] = READ.spin
  return { spin: smooth(slow, fast, g.vOverSigma), life: 0.5, clump: g.morph === 'IRREGULAR' ? 1 : 0, age: 0.3, heavy: smooth(READ.heavy[0], READ.heavy[1], g.stellarMass), omega: 0.02, xx: 1, yy: g.axisRatio * g.axisRatio, xy: 0, feed: 0, jet: false, axis: 0 }
}
