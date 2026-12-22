import { FACE_H as H, FACE_W as W, NO_INK } from './faces.constants'
import type { Ramp } from './skins.constants'
import { placed, times, turnedBack, type Pose, type Solid, type Turn3, type V3 } from './solids'

/* Turns solids into pixel art (LB-134): each part is drawn into a depth buffer with its solids melted together, then lit by one light from the upper left in the five tones of its ramp, with a short cast shadow, a dark line where a part ends in front of another, and no lone pixels. */

export type Marking = (x: number, y: number, z: number) => Ramp | undefined

export interface Skin {
  ramp: Ramp
  /* Another ramp at a point of the part's own space. */
  mark?: Marking
  shine?: number
  /* Lit from inside. */
  glow?: boolean
  /* Cut into flat faces. */
  facet?: boolean
  /* A wet shine: a wider highlight. */
  wet?: boolean
}

export interface Part {
  solids: readonly Solid[]
  skin: Skin
  /* How softly its solids melt together, in pixels. */
  melt: number
  on: 'head' | 'body'
  /* Swells out of what it lies on, with no line around it. */
  swell?: boolean
}

const TONE = { outline: 0, shadow: 1, middle: 2, light: 3, highlight: 4 } as const

const LIGHT: V3 = [-0.58, -0.58, 0.572]
const CUT = { shadow: 0.16, middle: 0.62, light: 0.972, lightFacet: 0.9, lightWet: 0.93 } as const
const CAST = { reach: 5, slope: 1, gap: 1.6, top: 0.3, drop: 0.12 } as const
const EDGE_GAP = 1.1
const FAR = -1e9
const GLOW_FACING = 0.55
const FACETS: readonly V3[] = Array.from({ length: 26 }, (_, k) => {
  const y = 1 - (2 * (k + 0.5)) / 26
  const a = k * 2.39996
  const r = Math.sqrt(1 - y * y)
  return [Math.cos(a) * r, y, Math.sin(a) * r]
})
const SIDES = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
] as const

interface Reach {
  x0: number
  x1: number
  y0: number
  y1: number
}

export class Sculptor {
  readonly ink = new Uint8Array(W * H).fill(NO_INK)
  readonly depth = new Float32Array(W * H).fill(FAR)
  readonly tone = new Int8Array(W * H).fill(-1)
  private readonly nx = new Float32Array(W * H)
  private readonly ny = new Float32Array(W * H)
  private readonly nz = new Float32Array(W * H)
  /* Each pixel's part, counted from 1. */
  private readonly owner = new Uint8Array(W * H)
  /* The part being added: where it already has a surface, hidden or not. */
  private readonly own = new Float32Array(W * H)
  private readonly ownBy = new Uint8Array(W * H)
  private readonly parts: Part[] = []
  private readonly poses: Pose[] = []

  add(part: Part, pose: Pose): void {
    this.parts.push(part)
    this.poses.push(pose)
    for (const solid of part.solids) {
      const at = placed(pose, solid.at)
      const turn = times(pose.turn, solid.turn)
      if (solid.box === true) {
        this.addBox(solid, at, turn)
      } else {
        this.addBall(solid, at, turn, part.melt)
      }
    }
  }

  /* The light, part of the picture at a time: rows y0 to y1. */
  shade(y0: number, y1: number): void {
    const { owner, nx, ny, nz, tone } = this
    for (let i = y0 * W; i < y1 * W; i++) {
      if (owner[i] === 0) {
        continue
      }
      const { skin } = this.parts[owner[i] - 1]
      const unit = 1 / Math.hypot(nx[i], ny[i], nz[i])
      let v = this.facing(i, unit, skin.facet === true) + (skin.shine ?? 0)
      if (this.inShadow(i)) {
        v = Math.min(v, CAST.top) - CAST.drop
      }
      const light = skin.wet === true ? CUT.lightWet : skin.facet === true ? CUT.lightFacet : CUT.light
      tone[i] = skin.glow === true ? (nz[i] * unit > GLOW_FACING ? TONE.light : TONE.middle) : v < CUT.shadow ? TONE.shadow : v < CUT.middle ? TONE.middle : v < light ? TONE.light : TONE.highlight
    }
  }

  /* After the outline: gives every pixel its ink. */
  colour(backlit: boolean): void {
    if (backlit) {
      this.backlight()
    }
    for (let i = 0; i < W * H; i++) {
      if (this.owner[i] !== 0) {
        this.ink[i] = this.rampAt(i)[this.tone[i]]
      }
    }
  }

  partAt(x: number, y: number): Part | undefined {
    return x < 0 || y < 0 || x >= W || y >= H || this.owner[y * W + x] === 0 ? undefined : this.parts[this.owner[y * W + x] - 1]
  }

  /* One pixel over the picture, unless something stands in front of `depth`. */
  put(x: number, y: number, ink: number, depth?: number): void {
    if (x < 0 || y < 0 || x >= W || y >= H || (depth !== undefined && this.depth[y * W + x] > depth + 2.5)) {
      return
    }
    this.ink[y * W + x] = ink
  }

  private addBall(solid: Solid, c: V3, m: Turn3, melt: number): void {
    const [rx, ry, rz] = solid.size
    const [wx, wy, wz] = [1 / (rx * rx), 1 / (ry * ry), 1 / (rz * rz)]
    const q = (i: number, j: number): number => m[i * 3] * m[j * 3] * wx + m[i * 3 + 1] * m[j * 3 + 1] * wy + m[i * 3 + 2] * m[j * 3 + 2] * wz
    const [a, b, d, e, f, g] = [q(0, 0), q(0, 1), q(0, 2), q(1, 1), q(1, 2), q(2, 2)]
    const { x0, x1, y0, y1 } = reachOf(c, Math.hypot(m[0] * rx, m[1] * ry, m[2] * rz), Math.hypot(m[3] * rx, m[4] * ry, m[5] * rz))
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const dx = x + 0.5 - c[0]
        const dy = y + 0.5 - c[1]
        const half = d * dx + f * dy
        const inside = half * half - g * (a * dx * dx + 2 * b * dx * dy + e * dy * dy - 1)
        if (inside < 0) {
          continue
        }
        const dz = (Math.sqrt(inside) - half) / g
        const nx = a * dx + b * dy + d * dz
        const ny = b * dx + e * dy + f * dz
        const nz = d * dx + f * dy + g * dz
        const unit = 1 / Math.hypot(nx, ny, nz)
        this.meltIn(y * W + x, c[2] + dz, nx * unit, ny * unit, nz * unit, melt)
      }
    }
  }

  private meltIn(i: number, z: number, nx: number, ny: number, nz: number, melt: number): void {
    const me = this.parts.length
    let depth = z
    if (this.ownBy[i] === me) {
      const had = this.own[i]
      const h = Math.max(0, Math.min(1, 0.5 + (0.5 * (z - had)) / melt))
      depth = had + (z - had) * h + melt * h * (1 - h)
      if (this.owner[i] === me) {
        nx = this.nx[i] + (nx - this.nx[i]) * h
        ny = this.ny[i] + (ny - this.ny[i]) * h
        nz = this.nz[i] + (nz - this.nz[i]) * h
      } else if (z < had) {
        return
      }
    }
    this.own[i] = depth
    this.ownBy[i] = me
    if (depth >= this.depth[i] || this.owner[i] === me) {
      this.write(i, depth, nx, ny, nz)
    }
  }

  private addBox(solid: Solid, c: V3, m: Turn3): void {
    const { size } = solid
    const { x0, x1, y0, y1 } = reachOf(c, Math.abs(m[0]) * size[0] + Math.abs(m[1]) * size[1] + Math.abs(m[2]) * size[2], Math.abs(m[3]) * size[0] + Math.abs(m[4]) * size[1] + Math.abs(m[5]) * size[2])
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const p = turnedBack(m, x + 0.5 - c[0], y + 0.5 - c[1], 0)
        let near = -FAR
        let far = FAR
        let axis = 0
        for (let k = 0; k < 3; k++) {
          const toward = m[6 + k]
          if (Math.abs(toward) < 1e-6) {
            near = Math.abs(p[k]) > size[k] ? FAR : near
            continue
          }
          const reach = size[k] * Math.sign(toward)
          const enter = (reach - p[k]) / toward
          if (enter < near) {
            near = enter
            axis = k
          }
          far = Math.max(far, (-reach - p[k]) / toward)
        }
        const i = y * W + x
        if (near >= far && c[2] + near >= this.depth[i]) {
          const out = Math.sign(m[6 + axis])
          this.write(i, c[2] + near, m[axis] * out, m[3 + axis] * out, m[6 + axis] * out)
        }
      }
    }
  }

  private write(i: number, depth: number, nx: number, ny: number, nz: number): void {
    this.depth[i] = depth
    this.nx[i] = nx
    this.ny[i] = ny
    this.nz[i] = nz
    this.owner[i] = this.parts.length
  }

  private facing(i: number, unit: number, facet: boolean): number {
    let [x, y, z] = [this.nx[i] * unit, this.ny[i] * unit, this.nz[i] * unit]
    if (facet) {
      let best = -2
      let cut = FACETS[0]
      for (const face of FACETS) {
        const near = face[0] * x + face[1] * y + face[2] * z
        if (near > best) {
          best = near
          cut = face
        }
      }
      ;[x, y, z] = cut
    }
    return x * LIGHT[0] + y * LIGHT[1] + z * LIGHT[2]
  }

  private inShadow(i: number): boolean {
    const reach = Math.min(CAST.reach, i % W, Math.floor(i / W))
    for (let n = 1; n <= reach; n++) {
      const j = i - n * (W + 1)
      if (this.owner[j] !== 0 && this.depth[j] > this.depth[i] + n * CAST.slope + CAST.gap) {
        return true
      }
    }
    return false
  }

  /* After every row is lit: a lone pixel of a tone takes its neighbours' tone. */
  clean(): void {
    const { owner, tone } = this
    for (let y = 1; y < H - 1; y++) {
      for (let x = 1; x < W - 1; x++) {
        const i = y * W + x
        if (owner[i] === 0) {
          continue
        }
        let same = 0
        let other = -1
        let votes = 0
        for (const [dx, dy] of SIDES) {
          const j = i + dx + dy * W
          if (owner[j] !== owner[i]) {
            continue
          }
          if (tone[j] === tone[i]) {
            same++
          } else if (votes === 0 || other === tone[j]) {
            other = tone[j]
            votes++
          }
        }
        if (same <= 1 && votes >= 2) {
          tone[i] = other
        }
      }
    }
  }

  /* A dark line where a part ends in front of another. */
  outline(): void {
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        if (this.owner[y * W + x] !== 0 && SIDES.some(([dx, dy]) => this.endsAt(x, y, dx, dy))) {
          this.tone[y * W + x] = TONE.outline
        }
      }
    }
  }

  /* Whether a part ends toward (dx, dy) and is thick enough there to carry a dark line: a thin limb keeps its colour, dark on the far side only, and not at all when one pixel wide. */
  private endsAt(x: number, y: number, dx: number, dy: number): boolean {
    const { owner, depth } = this
    const [xx, yy] = [x + dx, y + dy]
    if (xx < 0 || yy < 0 || xx >= W || yy >= H) {
      return false
    }
    const [i, j] = [y * W + x, yy * W + xx]
    if (owner[j] !== 0 && (owner[j] === owner[i] || depth[j] <= depth[i] + EDGE_GAP || this.parts[owner[j] - 1].swell === true)) {
      return false
    }
    const need = dx + dy < 0 ? 3 : 2
    for (let n = 1; n < need; n++) {
      const [bx, by] = [x - dx * n, y - dy * n]
      if (bx < 0 || by < 0 || bx >= W || by >= H || owner[by * W + bx] !== owner[i]) {
        return false
      }
    }
    return true
  }

  /* Against the dark of space the outline is lit instead, so a dark skin still has a shape. */
  private backlight(): void {
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = y * W + x
        if (this.owner[i] === 0 || this.tone[i] > TONE.shadow) {
          continue
        }
        if (SIDES.some(([dx, dy]) => x + dx >= 0 && x + dx < W && y + dy >= 0 && y + dy < H && this.owner[i + dx + dy * W] === 0)) {
          this.tone[i] = TONE.middle
        }
      }
    }
  }

  private rampAt(i: number): Ramp {
    const { skin } = this.parts[this.owner[i] - 1]
    if (skin.mark === undefined) {
      return skin.ramp
    }
    const pose = this.poses[this.owner[i] - 1]
    const p = turnedBack(pose.turn, (i % W) + 0.5 - pose.at[0], Math.floor(i / W) + 0.5 - pose.at[1], this.depth[i] - pose.at[2])
    return skin.mark(p[0], p[1], p[2]) ?? skin.ramp
  }
}

function reachOf(c: V3, across: number, down: number): Reach {
  return { x0: Math.max(0, Math.floor(c[0] - across)), x1: Math.min(W - 1, Math.ceil(c[0] + across)), y0: Math.max(0, Math.floor(c[1] - down)), y1: Math.min(H - 1, Math.ceil(c[1] + down)) }
}
