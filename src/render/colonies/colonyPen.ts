import { BAYER4 } from '../dither'
import { CLOUD_EDGE, VEIL_CLOUD, VEIL_ZERO } from '../relief/cloud.constants'
import type { CloudView } from '../relief/cloudView'
import type { Shading } from '../closeGlobeShade'
import type { SpriteBuffers } from '../closeGlobeSprite'
import { TAU } from '../globeLight'
import { BRIGHT_FROM, DUSK, DUSK_SPREAD, LIMB, MATERIALS, RIM_PX } from './colonies.constants'
import type { ColonyGlow } from './colonyGlow'
import type { Place } from './colonyPlace'

export interface ColonyFrame {
  s: Shading
  buf: SpriteBuffers
  glow: ColonyGlow
  /* The pixel of the sprite the globe's middle sits on. */
  half: number
  halfY: number
  /* The clouds above; null where none are drawn. */
  clouds: CloudView | null
}

/* What a spot of ground works is made of, by its place in the piece (both -1 to 1); -1 for bare ground. */
export type Tone = (i: number, j: number) => number

/* The pen a colony is drawn with (LB-143), into the picture of a globe just shaded: a spot is so far east and north of the colony's middle, in radii of the globe, and turns and leans with it. */
export class ColonyPen {
  R = 1
  lights = true
  /* The spot last asked for: its pixel, how far it faces the eye and how high the star stands over it. */
  x = 0
  y = 0
  z = 0
  lit = 0
  /* The way to the star on the screen, y down, and how low it is seen to stand. */
  toX = 0
  toY = 0
  low = 0
  private f: ColonyFrame = undefined as unknown as ColonyFrame
  private place: Place = undefined as unknown as Place
  private readonly out = new Float64Array(3)
  private readonly east = new Float64Array(3)
  private readonly north = new Float64Array(3)
  private atX = 0
  private atY = 0
  private cosLat = 1
  private tanLat = 0
  private dark = false
  private veil: CloudView['veil'] | null = null
  private phC = 0

  /* False where the whole place faces away. */
  over(f: ColonyFrame, place: Place, reach: number): boolean {
    const { s } = f
    this.f = f
    this.place = place
    this.R = s.R
    const turn = -s.rotTurns * TAU - Math.PI
    const cp = Math.cos(turn)
    const sp = Math.sin(turn)
    const seen = (to: Float64Array, x: number, y: number, z: number): void => {
      const q = x * sp + z * cp
      to[0] = x * cp - z * sp
      to[1] = y * s.viewCt + q * s.viewSt
      to[2] = q * s.viewCt - y * s.viewSt
    }
    seen(this.out, place.x, place.y, place.z)
    if (this.out[2] < -reach) {
      return false
    }
    seen(this.east, place.eastX, 0, place.eastZ)
    seen(this.north, place.northX, place.northY, place.northZ)
    /* Its middle stays a pixel of the globe up to the very edge, or a small globe would round it off. */
    const r = Math.min(s.R, Math.max(0, s.R - RIM_PX) / Math.max(LIMB, Math.hypot(this.out[0], this.out[1])))
    this.atX = Math.round(f.half + this.out[0] * r - 0.5)
    this.atY = Math.round(f.halfY - this.out[1] * r - 0.5)
    const flat = Math.hypot(s.lx, s.ly) || 1
    this.toX = s.lx / flat
    this.toY = -s.ly / flat
    this.low = s.ambient > 0 ? 0 : flat
    this.dark = s.ambient > 0
    this.cosLat = Math.sqrt(1 - place.y * place.y)
    this.tanLat = place.y / this.cosLat
    this.veil = f.clouds !== null && f.clouds.shown !== null && f.clouds.veil.width > 0 ? f.clouds.veil : null
    this.phC = s.phX + s.cloudRide
    return true
  }

  /* Looks up a spot. Its pixel keeps its place against the colony's middle as the globe turns. */
  spot(a: number, b: number): number {
    const { out, east, north, R } = this
    const c = Math.sqrt(1 - a * a - b * b)
    const du = (c - 1) * out[0] + a * east[0] + b * north[0]
    const dv = (c - 1) * out[1] + a * east[1] + b * north[1]
    this.x = this.atX + Math.round(du * R)
    this.y = this.atY - Math.round(dv * R)
    this.z = c * out[2] + a * east[2] + b * north[2]
    const { s } = this.f
    this.lit = this.dark ? -1 : (out[0] + du) * s.lx + (out[1] + dv) * s.ly + this.z * s.lz
    return this.z
  }

  /* 0 in full light, 1 in low light, 2 at night; `own` moves the moment a little. */
  hour(own: number): number {
    return this.lit > BRIGHT_FROM ? 0 : this.lit > DUSK + (own - 0.5) * DUSK_SPREAD ? 1 : 2
  }

  put(x: number, y: number, ink: number, glow = 0): void {
    const { buf } = this.f
    if (x < 0 || y < 0 || x >= buf.size || y >= buf.size) {
      return
    }
    const k = y * buf.stride + x
    if (buf.cover[k] === 0 || (this.veil !== null && this.clouded(x, y))) {
      return
    }
    buf.index[k] = ink
    if (glow > 0) {
      this.f.glow.add(k, ink, glow)
    }
  }

  /* Whether a cloud was drawn over the pixel (relief/cloudShade.ts). The turn and the height on the globe are read from the way to the colony's middle, close enough over its reach. */
  private clouded(x: number, y: number): boolean {
    const { out, east, north, place, R } = this
    const { s } = this.f
    const u = out[0] + (x - this.atX) / R
    const v = out[1] - (y - this.atY) / R
    const w = Math.sqrt(Math.max(0, 1 - u * u - v * v))
    const a = u * east[0] + v * east[1] + w * east[2]
    const b = u * north[0] + v * north[1] + w * north[2]
    const lat = place.lat - (b - (a * a * this.tanLat) / 2) / Math.PI
    const lon = place.lon + (a * (1 + b * this.tanLat)) / this.cosLat / TAU + s.cloudTurns
    const { texels, width } = this.veil as CloudView['veil']
    const rows = width >> 1
    const row = Math.min(rows - 1, Math.max(0, (lat * rows) | 0))
    const near = texels[row * width + (((lon - Math.floor(lon)) * width) & (width - 1))] & 255
    return near > VEIL_CLOUD && near - VEIL_ZERO > (BAYER4[(((y + s.phY) & 3) << 2) | ((x + this.phC) & 3)] - 0.5) * CLOUD_EDGE
  }

  /* A piece of ground works, `w` by `h` to either side of (a, b), turned by `turn`: every pixel of the globe that lies on it, once. A round one is as wide as high, and needs a smaller search. */
  lay(a: number, b: number, w: number, h: number, turn: number, tone: Tone, round: boolean): void {
    const { out, east, north, R } = this
    const { s } = this.f
    const c = Math.cos(turn)
    const d = Math.sin(turn)
    this.spot(a, b)
    const cx = this.x
    const cy = this.y
    const bulge = round ? w * w : w * w + h * h
    const half = (e: number, n: number): number =>
      Math.ceil(R * ((round ? w * Math.sqrt(e * e + n * n) : Math.abs(w * (e * c + n * d)) + Math.abs(h * (n * c - e * d))) + 0.5 * bulge)) + 1
    const nx = half(east[0], north[0])
    const ny = half(east[1], north[1])
    for (let y = cy - ny; y <= cy + ny; y++) {
      const v = out[1] - (y - this.atY) / R
      for (let x = cx - nx; x <= cx + nx; x++) {
        const u = out[0] + (x - this.atX) / R
        const off = 1 - u * u - v * v
        if (off <= LIMB) {
          continue
        }
        const z = Math.sqrt(off)
        const p = u * east[0] + v * east[1] + z * east[2] - a
        const q = u * north[0] + v * north[1] + z * north[2] - b
        const i = (p * c + q * d) / w
        const j = (q * c - p * d) / h
        if (i < -1 || i > 1 || j < -1 || j > 1) {
          continue
        }
        const is = tone(i, j)
        if (is < 0) {
          continue
        }
        const m = MATERIALS[is]
        const lit = this.dark ? -1 : u * s.lx + v * s.ly + z * s.lz
        const by = BAYER4[(((y + s.phY) & 3) << 2) | ((x + s.phX) & 3)] - 0.5
        if (lit > DUSK + by * DUSK_SPREAD) {
          this.put(x, y, lit > BRIGHT_FROM + by * DUSK_SPREAD ? m.hi : m.low)
        } else if (this.lights && m.lamp >= 0) {
          this.put(x, y, m.lamp, m.glow)
        } else if (m.night >= 0) {
          this.put(x, y, m.night)
        }
      }
    }
  }

  /* A line a pixel wide; every fifth pixel of it is a lamp. */
  line(a: number, b: number, toA: number, toB: number, is: number, lamp: number): void {
    const n = Math.max(1, Math.ceil(Math.hypot(toA - a, toB - b) * this.R))
    for (let k = 0; k <= n; k++) {
      if (this.spot(a + ((toA - a) * k) / n, b + ((toB - b) * k) / n) <= 0) {
        continue
      }
      const m = MATERIALS[k % 5 === 2 ? lamp : is]
      const hour = this.hour(0.5)
      if (hour < 2) {
        this.put(this.x, this.y, hour === 0 ? m.hi : m.low)
      } else if (this.lights && m.lamp >= 0) {
        this.put(this.x, this.y, m.lamp, m.glow)
      } else if (m.night >= 0) {
        this.put(this.x, this.y, m.night)
      }
    }
  }
}
