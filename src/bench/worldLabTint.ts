import { NONE } from '../systems/world/config'
import type { BuiltWorld } from '../systems/world/classes'
import { COUNTRY_RGB, type FrameInfo, type GlobeView } from './worldLabGlobe'
import { ICONS } from './worldLabIcons'
import type { WorldView } from './worldLabView'

/* The region layer of the lab globe, cell by cell: country fills and borders; red fronts; a union's members softening into its colour, with their old lines dashed inside it; a new country shimmering; plague as a pulsing green stain; famine as fields gone brown in their rows, greening again as they recover; and after a Fall the old borders breaking up into dust. Every mark is read from the view; only the pulse and shimmer move between ticks. */

const FRONT_RED: readonly number[] = [240, 52, 40]
const FRONT_HOT: readonly number[] = [255, 150, 90]
const SICK = ICONS.plague.rgb
const DRY: readonly number[] = [112, 70, 30]
const GREEN: readonly number[] = [96, 184, 72]
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16)

function bayer(x: number, y: number): number {
  return BAYER[(y & 3) * 4 + (x & 3)]
}

function mix(c: number[], rgb: readonly number[], a: number): void {
  c[0] += (rgb[0] - c[0]) * a
  c[1] += (rgb[1] - c[1]) * a
  c[2] += (rgb[2] - c[2]) * a
}

const col = [0, 0, 0]

export function tintRegions(g: GlobeView, world: BuiltWorld, v: WorldView, info: FrameInfo): void {
  const land = world.land
  const { cols } = world.surface
  const W = g.fb.width
  const flash = Math.floor(info.time * 4) % 2 === 0
  const pulse = 0.65 + 0.3 * Math.sin(info.time * 9)
  const slow = 0.5 + 0.5 * Math.sin(info.time * 3)
  const out = g.bytes
  const ownerAt = (cell: number): number => {
    const r = land.cellRegion[cell]
    return land.hab[cell] === 1 && land.habitable[r] === 1 ? v.owner[r] : NONE
  }
  const fighting = (a: number, b: number): boolean => v.wars.some((w) => (w.a === a && w.b === b) || (w.a === b && w.b === a))
  for (let o = 0; o < g.cellOf.length; o++) {
    const cell = g.cellOf[o]
    if (cell < 0) {
      continue
    }
    const px = o % W
    const py = (o - px) / W
    const b = o * 4
    const lit = g.litOf[o]
    const day = lit > 0.05 ? 0.62 + 0.38 * Math.min(1, lit * 1.4) : lit > -0.05 ? 0.4 : 0.2
    const r = land.cellRegion[cell]
    const home = land.hab[cell] === 1 && land.habitable[r] === 1
    const owner = ownerAt(cell)
    if (info.view === 'cities') {
      const dim = land.hab[cell] === 1 ? 0.5 : 0.32
      out[b] = out[b] * dim + 14 * (1 - dim)
      out[b + 1] = out[b + 1] * dim + 18 * (1 - dim)
      out[b + 2] = out[b + 2] * dim + 30 * (1 - dim)
      if (home) {
        stains(out, b, v, r, px, py, day, pulse, 0.7)
      }
      continue
    }
    col[0] = out[b]
    col[1] = out[b + 1]
    col[2] = out[b + 2]
    if (owner === NONE) {
      const grey = (col[0] + col[1] + col[2]) / 3
      const dim = land.hab[cell] === 1 ? 0.95 : 0.42
      const keep = land.hab[cell] === 1 ? 0.45 : 0.6
      col[0] = (col[0] * keep + grey * (1 - keep)) * dim
      col[1] = (col[1] * keep + grey * (1 - keep)) * dim
      col[2] = (col[2] * keep + grey * (1 - keep)) * dim
      const old = v.oldOwner === null || !home ? NONE : v.oldOwner[r]
      if (old !== NONE && bayer(px, py) < v.oldFade * v.oldFade) {
        const rgb = COUNTRY_RGB[v.countries[old].colour]
        mix(col, [rgb[0] * day, rgb[1] * day, rgb[2] * day], 0.55)
      }
    } else {
      const c = v.countries[owner]
      let rgb: readonly number[] = COUNTRY_RGB[c.colour]
      const line = v.member[r]
      if (line !== NONE && v.joined[r] > 0) {
        const from = COUNTRY_RGB[v.countries[line].colour]
        const k = v.joined[r] * v.joined[r]
        rgb = [rgb[0] + (from[0] - rgb[0]) * k, rgb[1] + (from[1] - rgb[1]) * k, rgb[2] + (from[2] - rgb[2]) * k]
      }
      const lum = (col[0] + col[1] + col[2]) / 765
      let k = day * (0.86 + 0.3 * lum) * (1 - 0.45 * v.devast[r])
      if (info.hoverCountry >= 0 && owner !== info.hoverCountry) {
        k *= 0.45
      }
      const fill = [rgb[0] * k, rgb[1] * k, rgb[2] * k]
      const right = cell - (cell % cols) + (((cell % cols) + 1) % cols)
      const down = cell + cols < land.cellRegion.length ? cell + cols : cell
      const ro = ownerAt(right)
      const dn = ownerAt(down)
      const other = ro !== owner && ro !== NONE ? ro : dn !== owner && dn !== NONE ? dn : -1
      const rr = land.cellRegion[right]
      const dr = land.cellRegion[down]
      const memberEdge = line !== NONE && ((ro === owner && v.member[rr] !== line) || (dn === owner && v.member[dr] !== line))
      if (other >= 0) {
        const war = fighting(owner, other)
        const edge = war ? (flash ? FRONT_HOT : FRONT_RED) : [Math.min(255, rgb[0] * 0.5 + 150), Math.min(255, rgb[1] * 0.5 + 150), Math.min(255, rgb[2] * 0.5 + 150)]
        const m = war ? 1 : day
        const rise = v.rising[r] > 0 && c.form === 0 ? v.rising[r] * slow : 0
        fill[0] = edge[0] * m + (255 - edge[0] * m) * rise
        fill[1] = edge[1] * m + (255 - edge[1] * m) * rise
        fill[2] = edge[2] * m + (255 - edge[2] * m) * rise
      } else if (memberEdge && (px + py) % 2 === 0) {
        fill[0] = Math.min(255, rgb[0] * 0.35 + 165) * day
        fill[1] = Math.min(255, rgb[1] * 0.35 + 165) * day
        fill[2] = Math.min(255, rgb[2] * 0.35 + 165) * day
      } else if ((v.taken[r] > 0 || v.front[r] === 1) && (px + py) % (v.taken[r] > 0 ? 2 : 3) === 0) {
        mix(fill, [FRONT_RED[0], FRONT_RED[1] * 0.6, FRONT_RED[2] * 0.6], pulse)
      } else if (v.rising[r] > 0 && c.form === 0 && (px + 2 * py) % 4 === 0) {
        mix(fill, [255, 255, 255], 0.55 * v.rising[r] * slow)
      }
      col[0] = fill[0] * 0.88 + col[0] * 0.12
      col[1] = fill[1] * 0.88 + col[1] * 0.12
      col[2] = fill[2] * 0.88 + col[2] * 0.12
    }
    out[b] = col[0]
    out[b + 1] = col[1]
    out[b + 2] = col[2]
    if (home) {
      stains(out, b, v, r, px, py, day, pulse, 1)
    }
  }
}

/* Plague: the region falls into shadow, with sick green specks pulsing in it; as it heals the shadow lifts and the specks thin out. Famine: the fields wash out to straw, and every other row turns dead brown; as they recover the rows green again. Both read over any country colour. */
function stains(out: Uint8ClampedArray, b: number, v: WorldView, r: number, px: number, py: number, day: number, pulse: number, strength: number): void {
  const p = v.plague[r]
  if (p > 0) {
    const shade = 1 - 0.55 * p * strength
    out[b] *= shade
    out[b + 1] *= shade
    out[b + 2] *= shade * 0.9
    if (bayer(px, py) < p * 0.3) {
      const a = (p >= 1 ? 0.6 + 0.4 * pulse : 0.7) * strength
      const lift = Math.max(day, 0.7)
      out[b] += (SICK[0] * lift - out[b]) * a
      out[b + 1] += (SICK[1] * lift - out[b + 1]) * a
      out[b + 2] += (SICK[2] * lift - out[b + 2]) * a
    }
  }
  const f = v.famine[r]
  if (f > 0) {
    const green = v.regrow[r]
    const wash = 0.6 * f * (1 - green) * strength
    const grey = (out[b] + out[b + 1] + out[b + 2]) / 3
    out[b] += (grey * 1.1 + 30 - out[b]) * wash
    out[b + 1] += (grey + 18 - out[b + 1]) * wash
    out[b + 2] += (grey * 0.7 - out[b + 2]) * wash
    if (py % 2 === 0) {
      const dry = bayer(px, py >> 1) >= green
      const rgb = dry ? DRY : GREEN
      const a = (dry ? 0.85 * Math.max(f, 0.6) : 0.65 * f) * strength
      out[b] += (rgb[0] * Math.max(day, 0.5) - out[b]) * a
      out[b + 1] += (rgb[1] * Math.max(day, 0.5) - out[b + 1]) * a
      out[b + 2] += (rgb[2] * Math.max(day, 0.5) - out[b + 2]) * a
    }
  }
}
