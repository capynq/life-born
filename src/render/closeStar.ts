import { BAYER4, bayer } from './dither'
import type { Framebuffer } from './framebuffer'
import { BOLD_WHOLE_PX, DEPTHS, EDGE_ANGLES, GIANT_BEND_FROM, GLOW_FULL_PX, HALO_FALL, LIT_COLUMN, MAP_H, MAP_W, MARK_INKS, POLE_LIFT, RIM_FROM_PX, RIM_PX, SPOT_FROM_DEPTH, STAR_KINDS, TABLE_N, TONE_UNITS, isSwollen, type StarKind } from './closeStar.constants'
import { ballTable, DEPTH_SHIFT, facePoint, stepBallTable, type FacePoint } from './ballTable'
import type { StarSurfaceLook } from './closeStarLook'
import { drawArches, drawWind } from './starArches'
import { detailOf, StarEdge } from './starEdge'
import { StarField } from './starField'
import { StarMap, type Skin } from './starMap'
import { markOf, overMark, spotsOfLook } from './starSpots'
import { tonesOf, type StarTones } from './starTones'
import type { SkinSheet } from './smallSkin'
import { turnOf } from './turnOf'
import { drawCrowns } from './rare/crown'

/* A star close up: its living surface, the light past its edge, its arches and its wind. Nothing here is built for a radius, so a star that grows on screen costs what a still one does. */

const TAU = 2 * Math.PI
const ADDRESS = (1 << DEPTH_SHIFT) - 1
const MAP_BITS = Math.log2(MAP_W)
const ROW_BITS = ADDRESS & ~(MAP_W - 1)
const SPOT_DEPTH = Math.floor(SPOT_FROM_DEPTH * DEPTHS)
export interface StarView {
  /* How far it has turned (radians), and the stars' own clock. */
  phase: number
  time: number
  /* The share of its light that gets out (1: no plates round it) and of the surface over what is drawn already. */
  glow?: number
  share?: number
}

/* What every row of one drawing shares. */
interface Row {
  fb: Framebuffer
  spot: readonly number[] | null
  ramp: readonly number[]
  tones: StarTones
  points: Int16Array
  table: Int32Array
  turn: number
  glow: number
  share: number
}

/* One pixel of the face, from its place there in radii: from the baked map, or worked out on the spot for a small still picture. */
type FaceInk = (x: number, y: number, px: number, py: number, o: number) => void

/* The pixels x0 to x1 of row py: the first stands at (x, y) in radii of the face, the next (stepX, stepY) further on. */
type RowRun = (py: number, x0: number, x1: number, x: number, y: number, stepX: number, stepY: number) => void

const LIT_TO = new Float64Array(16)

/* The rows of the disc and of the light round it. `run` draws the pixels of a row that lie safely inside. */
function drawBody(fb: Framebuffer, cx: number, cy: number, r: number, look: StarSurfaceLook, edge: StarEdge, share: number, run: RowRun, face: FaceInk): void {
  const kind = STAR_KINDS[look.kind]
  const wide = r * (1 + look.oblate)
  const detail = detailOf(r)
  const safe = isSwollen(look.kind) ? GIANT_BEND_FROM : 1
  const reach = edge.reach
  /* A leant star reaches up and down by more than its poles. */
  const tall = look.lean === undefined ? r : wide
  const top = Math.max(0, Math.ceil(cy - 0.5 - reach * tall))
  const bottom = Math.min(fb.height - 1, Math.floor(cy - 0.5 + reach * tall))
  const { pixels, width } = fb
  const lean = look.lean ?? 0
  const [cos, sin] = [Math.cos(lean), Math.sin(lean)]
  const spread = HALO_FALL.plain + HALO_FALL.detail * detail
  /* The light thins outward, so past a distance of its own no pixel of a dither step can be lit: most of the empty sky round a star is told by that alone. */
  for (let k = 0; k < LIT_TO.length; k++) {
    const lit = edge.edgeMost + Math.max(RIM_PX / r, edge.rayMost * spread * (1 - Math.sqrt((BAYER4[k] * HALO_FALL.thin) / HALO_FALL.steep)))
    LIT_TO[k] = Math.min(reach, lit) ** 2
  }
  const edgePixel = (px: number, py: number, level: number): void => {
    const across = px + 0.5 - cx
    const dx = lean === 0 ? across / wide : (across * cos + level * r * sin) / wide
    const dy = lean === 0 ? level : level * cos - (across * sin) / r
    const square = dx * dx + dy * dy
    if (square >= LIT_TO[(py & 3) * 4 + (px & 3)]) {
      return
    }
    const d = Math.sqrt(square)
    const t = turnOf(dx, dy) * EDGE_ANGLES
    const i = t | 0
    const f = t - i
    const end = edge.edge[i] + (edge.edge[i + 1] - edge.edge[i]) * f
    const past = d - end
    if (past <= 0) {
      const bend = 1 + (end - 1) * Math.min(1, Math.max(0, (d - safe) / (1 - GIANT_BEND_FROM)))
      face(dx / bend, dy / bend, px, py, py * width + px)
      return
    }
    const o = py * width + px
    if (share < 1 && bayer(px + 1, py + 2) >= share) {
      return
    }
    if (past * r < RIM_PX && r > RIM_FROM_PX) {
      pixels[o] = kind.rim
      return
    }
    const q = 1 - past / ((edge.rays[i] + (edge.rays[i + 1] - edge.rays[i]) * f) * spread)
    if (q <= 0) {
      return
    }
    const v = q * q * HALO_FALL.steep
    const b = bayer(px, py)
    if (v > b * HALO_FALL.thin) {
      const at = Math.max(0, v - 0.35)
      const k = v < 1 ? 0 : Math.min(kind.halo.length - 1, Math.floor(at) + (at % 1 > b ? 1 : 0))
      pixels[o] = kind.halo[k]
    }
  }
  for (let py = top; py <= bottom; py++) {
    const dy = (py + 0.5 - cy) / r
    const out = lean === 0 ? Math.sqrt(Math.max(0, reach * reach - dy * dy)) * wide : Math.sqrt(Math.max(0, (reach * wide) ** 2 - (dy * r) ** 2))
    const inner = safe * safe - dy * dy > 0 ? Math.sqrt(safe * safe - dy * dy) * (lean === 0 ? wide : r) : 0
    const from = Math.max(0, Math.ceil(cx - 0.5 - out))
    const to = Math.min(width - 1, Math.floor(cx - 0.5 + out))
    const x0 = Math.min(to + 1, Math.max(from, Math.ceil(cx - 0.5 - inner)))
    const x1 = inner === 0 ? x0 - 1 : Math.max(x0 - 1, Math.min(to, Math.floor(cx - 0.5 + inner)))
    for (let px = from; px < x0; px++) {
      edgePixel(px, py, dy)
    }
    if (x1 >= x0) {
      const across = x0 + 0.5 - cx
      if (lean === 0) {
        run(py, x0, x1, across / wide, dy, 1 / wide, 0)
      } else {
        run(py, x0, x1, (across * cos + dy * r * sin) / wide, dy * cos - (across * sin) / r, cos / wide, -sin / r)
      }
    }
    for (let px = x1 + 1; px <= to; px++) {
      edgePixel(px, py, dy)
    }
  }
}

function tableLine(y: number): number {
  return Math.min(TABLE_N - 1, Math.max(0, ((y + 1) * (TABLE_N / 2)) | 0)) * TABLE_N
}

export class CloseStar {
  private readonly map = new StarMap()
  private readonly edge = new StarEdge()
  private readonly nextEdge = new StarEdge()
  /* A fast spinner is flattened, and brighter at its poles. */
  private readonly rowLift = new Float32Array(MAP_H)
  private lifted = -1

  get builds(): number {
    return this.map.builds
  }

  /* One slice of what the look still owes, once a drawn frame; the share of the surface that shows. */
  step(look: StarSurfaceLook): number {
    return stepBallTable() ? this.map.step(look) : 0
  }

  /* Its skin in this kind, once made as finely as it is read, for a pair that shares one skin (touchingDraw.ts). */
  sheetOf(kind: StarKind): SkinSheet | null {
    const { now, next, marks } = this.map
    return next === null && now?.kind === kind && now.fine ? { points: now.points, marks, shift: 0 } : null
  }

  draw(fb: Framebuffer, cx: number, cy: number, r: number, look: StarSurfaceLook, view: StarView): void {
    const { now, next, share: over } = this.map
    if (now === null || !now.ready) {
      return
    }
    const { phase, time, glow = 1, share = 1 } = view
    this.liftRows(look)
    const turned = next !== null && over > 0
    this.drawSkin(fb, cx, cy, r, { ...look, kind: now.kind }, now, this.edge, { ...view, glow: turned ? glow * (1 - over) : glow }, share)
    if (turned) {
      this.drawSkin(fb, cx, cy, r, { ...look, kind: next.kind }, next, this.nextEdge, view, share * over)
    }
    if (share >= 1) {
      const worn = { ...look, kind: turned && over > 0.5 ? next.kind : now.kind }
      drawArches(fb, cx, cy, r, worn, phase, time)
      drawWind(fb, cx, cy, r, worn, time)
      if (worn.kind === 'brown') {
        drawCrowns(fb, cx, cy, r, worn.seed, time)
      }
    }
  }

  private drawSkin(fb: Framebuffer, cx: number, cy: number, r: number, look: StarSurfaceLook, skin: Skin, edge: StarEdge, { phase, time, glow = 1 }: StarView, share: number): void {
    edge.prepare(look, time)
    const t = tonesOf(look.kind)
    t.prepare(r, time)
    const row: Row = { fb, points: skin.points, spot: STAR_KINDS[look.kind].spot, ramp: STAR_KINDS[look.kind].ramp, tones: t, table: ballTable(), turn: Math.round((phase / TAU) * MAP_W) & (MAP_W - 1), glow: glow * Math.min(1, GLOW_FULL_PX / r), share }
    drawBody(
      fb, cx, cy, r, look, edge, share,
      (py, x0, x1, x, y, stepX, stepY) => this.paintRow(row, py, x0, x1, x, y, stepX, stepY),
      (x, y, px, py) => this.paintRow(row, py, px, px, x, y, 0, 0),
    )
  }

  /* As RowRun; on a star that does not lean, every pixel of a row reads one line of the table. */
  private paintRow(row: Row, py: number, x0: number, x1: number, x: number, y: number, stepX: number, stepY: number): void {
    const { fb, spot, ramp, points, table, turn, glow, share } = row
    const { base, gain, pulse, lift, emit, glow: light } = row.tones
    const { marks } = this.map
    const { rowLift } = this
    const { pixels, emissive } = fb
    const last = ramp.length - 1
    const line = tableLine(y)
    const step = stepX * (TABLE_N / 2)
    const dither = (py & 3) * 4
    let c = (x + 1) * (TABLE_N / 2)
    const lit = LIT_COLUMN[py & 3]
    const light4 = share < 1 ? glow : 4 * glow
    for (let px = x0, o = py * fb.width + x0; px <= x1; px++, o++, c += step) {
      if (share < 1 && bayer(px + 1, py + 2) >= share) {
        continue
      }
      const cell = table[(stepY === 0 ? line : tableLine(y + (px - x0) * stepY)) + (c | 0)]
      const depth = cell >>> DEPTH_SHIFT
      const at = cell & ADDRESS
      const line0 = at & ROW_BITS
      const q = line0 + ((at + turn) & (MAP_W - 1))
      const mark = marks[q]
      if (mark !== 0 && mark <= MARK_INKS && spot !== null && depth > SPOT_DEPTH) {
        pixels[o] = spot[mark - 1]
        continue
      }
      const point = points[q]
      const v = base[depth] + rowLift[line0 >> MAP_BITS] + ((point >> 8) + pulse[point & 255] + lift[mark]) * gain[depth] + 1 - BAYER4[dither + (px & 3)]
      const k = v <= 0 ? 0 : v >= last ? last : v | 0
      pixels[o] = ramp[k]
      if (share < 1 || (px & 3) === lit) {
        const e = light[depth] * light4
        const p = o * 3
        const i = k * 3
        emissive[p] += e * emit[i]
        emissive[p + 1] += e * emit[i + 1]
        emissive[p + 2] += e * emit[i + 2]
      }
    }
  }

  private liftRows(look: StarSurfaceLook): void {
    if (look.oblate !== this.lifted) {
      this.lifted = look.oblate
      for (let y = 0; y < MAP_H; y++) {
        this.rowLift[y] = poleLift(look.oblate, ((y + 0.5) / MAP_H - 0.5) * Math.PI)
      }
    }
  }
}


function poleLift(oblate: number, lat: number): number {
  return oblate * POLE_LIFT.gain * (lat * lat - POLE_LIFT.even)
}

const stillEdge = new StarEdge()
const WHOLE = [[0, 0]] as const
/* A small face takes the middle of what lies under each pixel, or strong clouds would turn to noise. */
const CORNERS = [[-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3], [0.3, 0.3], [0, 0]] as const

/* The same star as one still picture, with nothing baked for it: each pixel of its face is worked out. For cards. */
export function drawStillStar(fb: Framebuffer, cx: number, cy: number, r: number, look: StarSurfaceLook): void {
  const kind = STAR_KINDS[look.kind]
  const field = new StarField(look.kind, look.seed)
  const spots = spotsOfLook(look)
  const t = tonesOf(look.kind)
  t.prepare(r, 0)
  const p: FacePoint = { lat: 0, lon: 0, depth: 0 }
  const last = kind.ramp.length - 1
  const parts = 'bold' in kind && r < BOLD_WHOLE_PX ? CORNERS.map(([ox, oy]) => [ox / r, oy / r] as const) : WHOLE
  const face: FaceInk = (x, y, px, py, o) => {
    facePoint(x, y, p)
    const mark = spots.reduce((m, spot) => overMark(m, markOf(spot, p.lat, p.lon)), 0)
    if (mark > 0 && mark <= MARK_INKS && kind.spot !== null) {
      fb.pixels[o] = kind.spot[mark - 1]
      return
    }
    const depth = Math.min(DEPTHS - 1, Math.floor(p.depth * DEPTHS))
    const lift = poleLift(look.oblate, p.lat)
    let tone = 0
    for (const [ox, oy] of parts) {
      facePoint(x + ox, y + oy, p)
      const across = Math.cos(p.lat)
      field.at(across * Math.cos(p.lon), Math.sin(p.lat), across * Math.sin(p.lon))
      tone += field.tone / parts.length
    }
    const v = t.base[depth] + lift + (tone * TONE_UNITS + t.pulse[field.phase] + t.lift[mark]) * t.gain[depth]
    fb.pixels[o] = kind.ramp[Math.min(last, Math.max(0, Math.floor(v + 1 - bayer(px, py))))]
  }
  stillEdge.prepare(look, 0)
  drawBody(fb, cx, cy, r, look, stillEdge, 1, (py, x0, x1, x, y, stepX, stepY) => {
    for (let px = x0; px <= x1; px++) {
      face(x + (px - x0) * stepX, y + (px - x0) * stepY, px, py, py * fb.width + px)
    }
  }, face)
  drawArches(fb, cx, cy, r, look, 0, 0)
  if (look.kind === 'brown') {
    drawCrowns(fb, cx, cy, r, look.seed, 0)
  }
}
