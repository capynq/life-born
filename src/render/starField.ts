import { hash32 } from '../sim/rng'
import { isSwollen, STAR_KINDS, TORN, type StarKind, type StarKindLook } from './closeStar.constants'

/* The pattern of a star's surface at a point of the unit sphere: cells of rising gas with dark lanes between them, the long bands of a hot star, or a brown dwarf's torn clouds. Points asked for in order along a line share their lattice, so its hashes are read once a cell. */

const UNIT = 1 / 4294967296
const NEAR = 27
const JITTER = 1 / 1024

const eased = (t: number): number => t * t * (3 - 2 * t)

/* Smooth noise, 0 to 1. */
export class SmoothNoise {
  private readonly seed: number
  private ix = Number.NaN
  private iy = 0
  private iz = 0
  private readonly c = new Float64Array(8)

  constructor(seed: number) {
    this.seed = seed
  }

  at(x: number, y: number, z: number): number {
    const ix = Math.floor(x)
    const iy = Math.floor(y)
    const iz = Math.floor(z)
    const { c } = this
    if (ix !== this.ix || iy !== this.iy || iz !== this.iz) {
      this.ix = ix
      this.iy = iy
      this.iz = iz
      for (let k = 0; k < 8; k++) {
        c[k] = hash32(hash32(hash32(this.seed, ix + (k & 1)), iy + ((k >> 1) & 1)), iz + (k >> 2)) * UNIT
      }
    }
    const u = eased(x - ix)
    const v = eased(y - iy)
    const a = c[0] + (c[1] - c[0]) * u
    const b = c[2] + (c[3] - c[2]) * u
    const d = c[4] + (c[5] - c[4]) * u
    const e = c[6] + (c[7] - c[6]) * u
    const near = a + (b - a) * v
    return near + (d + (e - d) * v - near) * eased(z - iz)
  }
}

export class StarField {
  /* The last point asked for: how much brighter than its surroundings, and when in the pulse it is, 0 to 255. */
  tone = 0
  phase = 0
  private readonly look: StarKindLook
  private readonly giant: boolean
  private readonly seed: number
  private readonly wide: SmoothNoise
  private readonly bend: SmoothNoise
  private readonly fine: SmoothNoise
  private readonly holes: readonly SmoothNoise[]
  private ix = Number.NaN
  private iy = 0
  private iz = 0
  private readonly px = new Float64Array(NEAR)
  private readonly py = new Float64Array(NEAR)
  private readonly pz = new Float64Array(NEAR)
  private readonly id = new Uint32Array(NEAR)

  constructor(kind: StarKind, seed: number) {
    this.look = STAR_KINDS[kind]
    this.giant = isSwollen(kind)
    this.seed = seed
    this.wide = new SmoothNoise(seed + 9)
    this.bend = new SmoothNoise(seed + 1)
    this.fine = new SmoothNoise(seed + 5)
    this.holes = [11, 12, 13].map((salt) => new SmoothNoise(seed + salt))
  }

  at(x: number, y: number, z: number): void {
    const { pattern } = this.look
    if ('bands' in pattern) {
      this.band(x, y, z, pattern.bands)
    } else if ('torn' in pattern) {
      this.torn(x, y, z, pattern.torn)
    } else {
      this.cell(x, y, z, pattern.cells, pattern.lane)
    }
  }

  private band(x: number, y: number, z: number, bands: number): void {
    const wave = this.wide.at(x * 2.2, y * 2.2, z * 2.2)
    const b = Math.sin(y * bands + wave * 5.5)
    this.tone = 0.3 * b + 0.55 * (this.fine.at(x * 5, y * 15, z * 5) - 0.5) - (Math.abs(b) < 0.12 ? 0.3 : 0)
    this.phase = ((wave * 2 + (x + z) * 0.25) * 256) & 255
  }

  /* Dark cloud bands, and where one is torn the hot gas under it. */
  private torn(x: number, y: number, z: number, bands: number): void {
    const lat = Math.asin(Math.max(-1, Math.min(1, y)))
    const waver = (this.wide.at(x * TORN.wide, lat * bands * 0.5, z * TORN.wide) - 0.5) * TORN.waver
    const band = Math.sin((lat + waver) * bands + (this.seed % 97))
    const [round, up] = TORN.fine
    const cool = TORN.band * band + TORN.thread * (this.fine.at(x * round, (lat + waver) * up, z * round) - 0.5)
    let hole = 0
    let scale: number = TORN.hole
    let weight = 0.57
    for (const noise of this.holes) {
      hole += weight * noise.at(x * scale, ((lat + waver * TORN.holeLean) * bands * scale) / TORN.hole, z * scale)
      scale *= 2
      weight /= 2
    }
    const open = Math.min(1, (hole - TORN.from) * TORN.gain + (band < TORN.bandUnder ? TORN.inBand : -TORN.inBand))
    const share = eased(Math.min(1, Math.max(0, (open - TORN.open[0]) / (TORN.open[1] - TORN.open[0]))))
    this.tone = cool + (TORN.glow + TORN.bright * open - cool) * share
    this.phase = (hole * 1024) & 255
  }

  private cell(x: number, y: number, z: number, cells: number, lane: number): void {
    const warp = (this.bend.at(x * 4, y * 4, z * 4) - 0.5) * 0.7
    const cx = x * cells + warp
    const cy = y * cells
    const cz = z * cells - warp
    this.gather(Math.floor(cx), Math.floor(cy), Math.floor(cz))
    const { px, py, pz } = this
    let best = 9
    let second = 9
    let at = 0
    for (let k = 0; k < NEAR; k++) {
      const dx = px[k] - cx
      const dy = py[k] - cy
      const dz = pz[k] - cz
      const d = dx * dx + dy * dy + dz * dz
      if (d < best) {
        second = best
        best = d
        at = k
      } else if (d < second) {
        second = d
      }
    }
    const open = Math.sqrt(second) - Math.sqrt(best)
    const id = this.id[at]
    const own = (id >>> 24) / 255 - 0.5
    const wide = this.wide.at(x * 2.6, y * 2.6, z * 2.6) - 0.5
    let tone = (open < lane ? -0.75 * (1 - open / lane) : 0.24) + own * (this.giant ? 0.55 : 0.32) + wide
    if (this.giant) {
      tone += 0.1 * wide + 0.55 * Math.min(1, open * 1.7) - 0.25 + (this.fine.at(x * 9, y * 9, z * 9) - 0.5) * 0.35
    }
    this.tone = tone
    this.phase = (id >>> 16) & 255
  }

  private gather(ix: number, iy: number, iz: number): void {
    if (ix === this.ix && iy === this.iy && iz === this.iz) {
      return
    }
    this.ix = ix
    this.iy = iy
    this.iz = iz
    let n = 0
    for (let i = ix - 1; i <= ix + 1; i++) {
      const hx = hash32(this.seed, i)
      for (let j = iy - 1; j <= iy + 1; j++) {
        const hy = hash32(hx, j)
        for (let k = iz - 1; k <= iz + 1; k++, n++) {
          const h = hash32(hy, k)
          this.px[n] = i + (h & 1023) * JITTER
          this.py[n] = j + ((h >>> 10) & 1023) * JITTER
          this.pz[n] = k + ((h >>> 20) & 1023) * JITTER
          this.id[n] = Math.imul(h, 0x9e3779b1)
        }
      }
    }
  }
}
