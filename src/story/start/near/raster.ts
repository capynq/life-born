import { BAYER, clamp } from '../../base/math'
import type { Screen } from '../../base/screen'
import { NOTHING, RIMS, TONES } from './near.constants'
import type { Mesh } from './mesh'

/* Where the points of a mesh stand on the picture and how the light falls on each. */
export interface Lit {
  x: Float32Array
  y: Float32Array
  z: Float32Array
  /* The light itself, what it gives to a skin that leans along or about the body, and the cold light on the edge. */
  tone: Float32Array
  along: Float32Array
  about: Float32Array
  rim: Float32Array
  /* More than 0 where it looks at the viewer. */
  face: Float32Array
}

export const litOf = (n: number): Lit => ({ x: new Float32Array(n), y: new Float32Array(n), z: new Float32Array(n), tone: new Float32Array(n), along: new Float32Array(n), about: new Float32Array(n), rim: new Float32Array(n), face: new Float32Array(n) })

export interface Paint {
  /* One opaque cell for each material, step of the rim and tone. */
  inks: Uint32Array
  /* How much of the small things of a skin is seen, 0 to 1. */
  fine: number
  /* The material one sees through, or -1: glass takes a little of the light behind it and gives its own where it shines. */
  clear: number
}

const FAR = -1e9
const DITHER = Float32Array.from(BAYER, (v) => v - 0.5)

/* Draws the pieces of her on a sheet, the nearer over the farther, that is laid into picture after picture until she has changed enough. */
export class Raster {
  private sheet = new Uint32Array(0)
  private depth = new Float32Array(0)
  private w = 0
  private h = 0

  private x0 = 0
  private x1 = 0
  private y0 = 0
  private y1 = 0

  /* An empty sheet for a picture so large; only these cells of it are used. */
  open(w: number, h: number, left: number, top: number, right: number, end: number): void {
    if (w !== this.w || h !== this.h) {
      this.w = w
      this.h = h
      this.depth = new Float32Array(w * h)
      this.sheet = new Uint32Array(w * h)
    }
    this.x0 = clamp(Math.floor(left), 0, w)
    this.x1 = clamp(Math.ceil(right), 0, w)
    this.y0 = clamp(Math.floor(top), 0, h)
    this.y1 = clamp(Math.ceil(end), 0, h)
    for (let row = this.y0 * w; row < this.y1 * w; row += w) {
      this.depth.fill(FAR, row + this.x0, row + this.x1)
      this.sheet.fill(0, row + this.x0, row + this.x1)
    }
  }

  /* Whether the sheet is for a picture of this size. */
  fits(s: Screen): boolean {
    return s.w === this.w && s.h === this.h
  }

  lay({ px32 }: Screen): void {
    const { sheet, w, x0, x1 } = this
    for (let row = this.y0 * w; row < this.y1 * w; row += w) {
      for (let o = row + x0; o < row + x1; o++) {
        if (sheet[o] !== 0) {
          px32[o] = sheet[o]
        }
      }
    }
  }

  /* How near what stands in a cell is. */
  at(x: number, y: number): number {
    const i = Math.floor(x)
    const j = Math.floor(y)
    return i < 0 || j < 0 || i >= this.w || j >= this.h ? FAR : this.depth[j * this.w + i]
  }

  draw(mesh: Mesh, p: Lit, look: Paint): void {
    const { tris, hollow } = mesh
    const { face } = p
    const side = hollow ? -1 : 1
    for (let k = 0; k < tris.length; k += 3) {
      const a = tris[k]
      const b = tris[k + 1]
      const c = tris[k + 2]
      if (face[a] * side > 0 || face[b] * side > 0 || face[c] * side > 0) {
        this.tri(mesh, p, look, a, b, c)
      }
    }
  }

  private tri({ uv, skin }: Mesh, p: Lit, { inks, fine, clear }: Paint, a: number, b: number, c: number): void {
    const ax = p.x[a]
    const ay = p.y[a]
    let bx = p.x[b] - ax
    let by = p.y[b] - ay
    let cx = p.x[c] - ax
    let cy = p.y[c] - ay
    let area = bx * cy - cx * by
    if (area === 0) {
      return
    }
    if (area < 0) {
      const keep = b
      b = c
      c = keep
      ;[bx, by, cx, cy] = [cx, cy, bx, by]
      area = -area
    }
    const x0 = Math.max(0, Math.ceil(ax + Math.min(0, bx, cx) - 0.5))
    const x1 = Math.min(this.w - 1, Math.floor(ax + Math.max(0, bx, cx) - 0.5))
    const y0 = Math.max(0, Math.ceil(ay + Math.min(0, by, cy) - 0.5))
    const y1 = Math.min(this.h - 1, Math.floor(ay + Math.max(0, by, cy) - 0.5))
    if (x0 > x1 || y0 > y1) {
      return
    }
    const one = 1 / area
    /* Shares of the second and the third point, and how they go from cell to cell. */
    const bdx = cy * one
    const bdy = -cx * one
    const cdx = -by * one
    const cdy = bx * one
    const { depth, sheet, w } = this
    const { w: sw, data } = skin
    const { z: pz, tone: pt, along: pl, about: po, rim: pr } = p
    const za = pz[a], zb = pz[b] - za, zc = pz[c] - za
    const ta = pt[a], tb = pt[b] - ta, tc = pt[c] - ta
    const la = pl[a], lb = pl[b] - la, lc = pl[c] - la
    const oa = po[a], ob = po[b] - oa, oc = po[c] - oa
    const ra = pr[a], rb = pr[b] - ra, rc = pr[c] - ra
    const ua = uv[a * 2], ub = uv[b * 2] - ua, uc = uv[c * 2] - ua
    const va = uv[a * 2 + 1], vb = uv[b * 2 + 1] - va, vc = uv[c * 2 + 1] - va
    for (let y = y0; y <= y1; y++) {
      const dy = y + 0.5 - ay
      let f = (x0 + 0.5 - ax) * bdx + dy * bdy
      let g = (x0 + 0.5 - ax) * cdx + dy * cdy
      const row = y * w
      let inside = false
      const dots = (y & 3) * 4
      for (let x = x0; x <= x1; x++, f += bdx, g += cdx) {
        if (f < 0 || g < 0 || f + g > 1) {
          if (inside) {
            break
          }
          continue
        }
        inside = true
        const z = za + zb * f + zc * g
        const o = row + x
        if (z <= depth[o]) {
          continue
        }
        const q = data[((va + vb * f + vc * g) | 0) * sw + ((ua + ub * f + uc * g) | 0)]
        const is = q & 255
        if (is === NOTHING) {
          continue
        }
        depth[o] = z
        const dot = DITHER[dots + (x & 3)]
        const lean = ((((q >>> 16) & 255) - 128) * (la + lb * f + lc * g) + ((q >>> 24) - 128) * (oa + ob * f + oc * g)) * fine
        const tone = (ta + tb * f + tc * g + (((q >>> 8) & 255) - 128) * 0.0079 + lean * 0.0079) * TONES + dot
        const t = tone < 0 ? 0 : tone > TONES - 1 ? TONES - 1 : tone | 0
        const rim = (ra + rb * f + rc * g) * RIMS + dot
        const r = rim < 0 ? 0 : rim > RIMS - 1 ? RIMS - 1 : rim | 0
        const ink = inks[(is * RIMS + r) * TONES + t]
        sheet[o] = is === clear ? glass(sheet[o], ink, t > 12 ? 236 : t > 10 ? 150 : 44 + r * 34) : ink
      }
    }
  }
}

/* `much` of 256 is the ink, the rest what is seen through it. */
function glass(was: number, ink: number, much: number): number {
  const redBlue = (Math.imul(was & 0xff00ff, 256 - much) + Math.imul(ink & 0xff00ff, much)) >>> 8
  const green = (Math.imul(was & 0xff00, 256 - much) + Math.imul(ink & 0xff00, much)) >>> 8
  return (0xff000000 | (redBlue & 0xff00ff) | (green & 0xff00)) >>> 0
}
