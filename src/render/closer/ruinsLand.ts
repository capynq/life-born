import { hash32 } from '../../sim/rng'
import { bayer } from '../dither'
import type { CloserScene } from './draw'
import { GROUND } from './ground'
import type { Spec } from './grammar'
import { ROLE } from './palette'
import { dot, pixAt, type Pix } from './sprites'
import { VIEW_W } from './types'

/* Ruins of a land that changed under them (LB-132 slice A). Iced: snow on every roof, ledge and roof garden, frost on the walls, drifts against them, the ground and the river frozen white. Dried: sand banked against the walls and filling the lanes, the walls bleached, the roof gardens dead, the fields and the river bed cracked, the shallows gone to mud. Drowned: the water stands on the lower walls. All are quiet: no growth, no smoke, nothing new. */

const isBuilt = (v: number): boolean => v >= ROLE.roofL && v !== 255

/* The lot's box: its footprint and everything a building lifts above it. */
function eachBuilt(p: Pix, s: Spec, visit: (i: number, x: number, y: number, top: boolean, row: number) => void): void {
  const y0 = Math.max(p.y0, s.y - s.h - 6)
  const y1 = Math.min(p.y1, s.y + s.d)
  for (let x = Math.max(p.x0, s.x); x < Math.min(p.x1, s.x + s.w); x++) {
    let top = true
    for (let y = y0; y < y1; y++) {
      const i = pixAt(p, x, y)
      if (!isBuilt(p.data[i])) {
        top = true
        continue
      }
      visit(i, x, y, top, y1 - 1 - y)
      top = false
    }
  }
}

export function icedBuilding(p: Pix, s: Spec): void {
  eachBuilt(p, s, (i, x, y, top, row) => {
    const v = p.data[i]
    if (top || v === ROLE.garden || v === ROLE.roofL || v === ROLE.roof || (row < 2 && bayer(x, y) < 0.6)) {
      p.data[i] = ROLE.snow
    } else if (bayer(x, y) < (v === ROLE.accent || v === ROLE.roofD ? 0.6 : 0.22)) {
      p.data[i] = ROLE.iceL
    }
  })
  const lean = hash32(s.seed, 0x1ced) & 1
  for (let k = 0; k < 3; k++) {
    dot(p, lean ? s.x + s.w + k : s.x - 1 - k, s.y + s.d - 1 - (k === 0 ? 1 : 0), ROLE.snow)
  }
}

/* The risen water over a drowned town: the lower walls of every building under it. */
export function drownedBuilding(p: Pix, s: Spec): void {
  const line = 1 + (hash32(s.seed, 0xd0e5) % 2)
  eachBuilt(p, s, (i, x, y, _top, row) => {
    if (row < line || (row === line && bayer(x, y) < 0.4)) {
      p.data[i] = bayer(x, y) < 0.25 ? ROLE.water2 : ROLE.shallow
    }
  })
}

export function driedBuilding(p: Pix, s: Spec): void {
  const lean = hash32(s.seed, 0xd1ed) & 1
  const deep = 1 + (hash32(s.seed, 0x5a4d) % 3)
  eachBuilt(p, s, (i, x, y, _top, row) => {
    const across = lean ? x - s.x : s.x + s.w - 1 - x
    const bank = deep - Math.floor((across * deep) / Math.max(1, s.w))
    if (row < bank || (row === bank && bayer(x, y) < 0.5)) {
      p.data[i] = ROLE.sand
    } else if (p.data[i] === ROLE.garden) {
      p.data[i] = ROLE.fieldDry
    } else if ((p.data[i] === ROLE.wall || p.data[i] === ROLE.wallD || p.data[i] === ROLE.roof || p.data[i] === ROLE.roofD || p.data[i] === ROLE.accent) && bayer(x, y) < 0.5) {
      p.data[i] = ROLE.dust
    }
  })
  for (let k = 0; k < deep + 1; k++) {
    dot(p, lean ? s.x - 1 - k : s.x + s.w + k, s.y + s.d - 1, ROLE.sand)
  }
}

const OPEN = new Set<number>([ROLE.land0, ROLE.land1, ROLE.land2, ROLE.fieldA, ROLE.fieldB, ROLE.fieldDry, ROLE.tree, ROLE.path, ROLE.road, ROLE.roadLine, ROLE.rail, ROLE.sand, ROLE.dust])

/* The frozen ground: open land and lanes under snow with a few bare patches, trees to dark stumps, the river and the edge of the sea to ice. */
export function icedGround(s: CloserScene, noise: Float32Array): void {
  const { ground } = s
  const { data, x0, x1, y0, y1 } = s.pix
  for (let y = y0, i = 0; y < y1; y++) {
    for (let x = x0; x < x1; x++, i++) {
      const v = data[i]
      const n = noise[i]
      if (v === ROLE.tree) {
        data[i] = bayer(x, y) < 0.3 ? ROLE.treeDark : ROLE.snow
      } else if (OPEN.has(v)) {
        data[i] = n > 0.66 && bayer(x, y) < 0.18 ? v : n < 0.3 && bayer(x, y) < 0.3 ? ROLE.iceL : ROLE.snow
      } else if (v === ROLE.river || (ground.kind[i] === GROUND.shallow && n > 0.35)) {
        data[i] = (hash32(s.seed, y * VIEW_W + x) & 31) === 0 ? ROLE.iceCrack : bayer(x, y) < 0.3 ? ROLE.iceL : ROLE.ice
      }
    }
  }
}

/* The dried ground: open land to sand and bleached dust, fields and trees to dry stubble, a net of cracks, the river bed and the old shallows to mud. */
export function driedGround(s: CloserScene, noise: Float32Array): void {
  const { ground } = s
  const { data, x0, x1, y0, y1 } = s.pix
  for (let y = y0, i = 0; y < y1; y++) {
    for (let x = x0; x < x1; x++, i++) {
      const v = data[i]
      const n = noise[i]
      const crack = Math.abs(n - 0.5) < 0.018
      if (v === ROLE.river || ground.kind[i] === GROUND.shallow) {
        data[i] = crack ? ROLE.rubbleD : bayer(x, y) < 0.4 ? ROLE.fieldDry : ROLE.mud
      } else if (v === ROLE.tree || v === ROLE.treeDark) {
        data[i] = bayer(x, y) < 0.25 ? ROLE.rubbleD : ROLE.fieldDry
      } else if (OPEN.has(v)) {
        data[i] = crack ? ROLE.rubbleD : n > 0.42 || bayer(x, y) < 0.5 ? ROLE.sand : ROLE.fieldDry
      }
    }
  }
}
