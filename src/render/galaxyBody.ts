import { CLOUD_FACTOR } from './cloudLayer'
import { BODY_TABLE, CROWD, EDGE, GAS, GAS_DEEP, GAS_OLD, GAS_YOUNG, GATHER_BALL, GATHER_YOUNG, TILE_TURN, WISP, type Gather } from './galaxyBody.constants'
import type { BodySink } from './galaxyBodyPlane'
import { readColour, readTable, TABLE_SCALE, wispAt, type BodyTable } from './galaxyBodyTable'
import { EXTENT } from './galaxyForm.constants'
import { mix, smooth, type GalaxySpec } from './galaxyShape'
import { bulgeTilt } from './galaxyStamp'
import { crowdAt, type Crowd } from './galaxyCrowd'

/* One shape of a galaxy as its body is laid: its table, how it lies on screen and its share while one shape changes into the next. */
export interface BodyLayer {
  spec: GalaxySpec
  table: BodyTable
  q: number
  angle: number
  weight: number
}

export interface BodyLook {
  cx: number
  cy: number
  R: number
  turn: number
  /* 0 to 1: how much of the body is there, and how far the galaxy is lit by being pointed at or chosen. */
  share: number
  lit: number
  /* How much of the light past the body is there: it also marks a lit galaxy while that is still painted. */
  halo: number
  tint: readonly number[]
  /* How its real stars lie, and how far the form is trusted to say where its light is. */
  crowd: Crowd | null
}

/* The way from a point about the galaxy's middle on screen to its own plane, in radii times `scale`. */
export interface PlaneMap {
  ax: number
  ay: number
  bx: number
  by: number
  ca: number
  sa: number
  qb: number
}

export function planeMapOf(layer: Pick<BodyLayer, 'spec' | 'q' | 'angle'>, R: number, turn: number, scale: number): PlaneMap {
  const disc = layer.spec.disc > 0
  const k = scale / R
  const uq = 1 / (disc ? layer.q : 1)
  const ca = Math.cos(layer.angle)
  const sa = Math.sin(layer.angle)
  const ct = Math.cos(turn)
  const st = Math.sin(turn)
  return {
    ax: (ca * ct - sa * uq * st) * k,
    ay: (sa * ct + ca * uq * st) * k,
    bx: (-ca * st - sa * uq * ct) * k,
    by: (-sa * st + ca * uq * ct) * k,
    ca: ca * k,
    sa: sa * k,
    qb: bulgeTilt(disc, layer.q),
  }
}

/* Where the light round a galaxy ends, by direction: a round edge bent a little by the reach of its real stars. Only the slow bends are kept (once and twice round), so no bean is cut out of it. */
export interface BodyEdge {
  /* Its middle about the form's own. */
  x: number
  y: number
  mean: number
  c1: number
  s1: number
  c2: number
  s2: number
}

/* What the light round a galaxy is shaped by, in units of which `radius` make one of its form: the reach of the stars in even steps of direction from -PI (galaxyOutlineProfile), and the middle it is measured from about the form's own. */
export interface StarReach {
  x: number
  y: number
  reach: ArrayLike<number>
  radius: number
}

/* The edge in radii of the form: round the form's middle while the stars' own is near it, else round theirs. */
export function bodyEdgeOf(stars: StarReach | null): BodyEdge {
  const edge: BodyEdge = { x: 0, y: 0, mean: EDGE.least, c1: 0, s1: 0, c2: 0, s2: 0 }
  if (stars === null || stars.reach.length === 0) {
    return edge
  }
  const { radius } = stars
  const away = smooth(CROWD.home[0], CROWD.home[1], Math.hypot(stars.x, stars.y) / radius)
  const most = mix(EDGE.most, CROWD.far, away)
  const n = stars.reach.length
  edge.x = (stars.x / radius) * away
  edge.y = (stars.y / radius) * away
  edge.mean = 0
  for (let b = 0; b < n; b++) {
    const a = ((b + 0.5) / n) * 2 * Math.PI - Math.PI
    const r = Math.min(most, Math.max(EDGE.least, stars.reach[b] / radius))
    edge.mean += r / n
    edge.c1 += (2 * EDGE.shape * r * Math.cos(a)) / n
    edge.s1 += (2 * EDGE.shape * r * Math.sin(a)) / n
    edge.c2 += (2 * EDGE.shape * r * Math.cos(2 * a)) / n
    edge.s2 += (2 * EDGE.shape * r * Math.sin(2 * a)) / n
  }
  return edge
}

/* Moves an edge towards a newer one by a share of the way. */
export function easeEdge(edge: BodyEdge, goal: BodyEdge, share: number): void {
  for (const k of ['x', 'y', 'mean', 'c1', 's1', 'c2', 's2'] as const) {
    edge[k] += (goal[k] - edge[k]) * share
  }
}

/* The furthest it may go from the form's middle. */
export const edgeReach = (e: BodyEdge): number => e.mean + Math.hypot(e.c1, e.s1) + Math.hypot(e.c2, e.s2) + Math.hypot(e.x, e.y)

/* The edge along a direction from its middle, given by its cosine and sine. */
export const edgeAt = (e: BodyEdge, c: number, s: number): number => e.mean + e.c1 * c + e.s1 * s + e.c2 * (c * c - s * s) + e.s2 * 2 * c * s

/* The form is trusted alone from here. */
const CROWD_SEEN = 0.995

/* One row of cells being laid: its light so far, and the light of the shape at work on it. Whole rows are worked through at a time, so that no number is handed on cell by cell. */
interface Row {
  n: number
  /* The first cell and the way to the next, about the galaxy's middle in radii. */
  x: number
  step: number
  y: number
}
const row: Row = { n: 0, x: 0, step: 0, y: 0 }
let sum = new Float32Array(0)
let light = new Float32Array(0)
const three = new Float32Array(3)

/* Lays a galaxy's body: the light round it, then each of its shapes, cut by the clouds. */
export function layBody(sink: BodySink, layers: readonly BodyLayer[], look: BodyLook, edge: BodyEdge): void {
  const { cx, cy, R, share, lit, tint } = look
  const halo = look.halo * mix(EDGE.rest * share, mix(EDGE.far, EDGE.lit, look.halo > 0 ? Math.min(1, share / look.halo) : 1), lit)
  if (share <= 0 && halo <= 0) {
    return
  }
  const agree = look.crowd === null ? 1 : look.crowd.agree
  const crowd = share > 0 && agree < CROWD_SEEN ? look.crowd : null
  const colour = haloColour(layers)
  const shapes = share > 0 ? layers.map((l) => shapeOf(l, look.turn)) : []
  const most = R * Math.max(halo > 0 ? edgeReach(edge) : 0, crowd === null ? (share > 0 ? EXTENT : 0) : CROWD.span)
  const x0 = Math.max(0, Math.floor((cx - most) / CLOUD_FACTOR))
  const x1 = Math.min(sink.width - 1, Math.ceil((cx + most) / CLOUD_FACTOR))
  const y1 = Math.min(sink.height - 1, Math.ceil((cy + most) / CLOUD_FACTOR))
  const level = Math.max(0, Math.log2(R / WISP.tile))
  const gain = share * mix(1, GAS.lit, lit)
  if (sum.length < 3 * sink.width) {
    sum = new Float32Array(3 * sink.width)
    light = new Float32Array(3 * sink.width)
  }
  row.step = (2 * CLOUD_FACTOR) / R
  for (let y = Math.max(0, Math.floor((cy - most) / CLOUD_FACTOR)); y <= y1; y++) {
    const from = x0 + ((x0 + y) & 1)
    row.n = Math.floor((x1 - from) / 2) + 1
    if (row.n <= 0) {
      continue
    }
    row.x = ((from + 0.5) * CLOUD_FACTOR - cx) / R
    row.y = ((y + 0.5) * CLOUD_FACTOR - cy) / R
    sum.fill(0, 0, 3 * row.n)
    if (halo > 0) {
      haloRow(halo, edge, colour)
    }
    for (const shape of shapes) {
      light.fill(0, 0, 3 * row.n)
      formRow(shape, agree * gain * shape.weight)
      if (crowd !== null) {
        crowdRow(crowd, (1 - agree) * gain * shape.weight, colour)
      }
      cloudRow(shape, Math.floor(level), level - Math.floor(level))
    }
    sink.layBodyRow(y, from, row.n, sum, tint)
  }
}

function haloRow(halo: number, edge: BodyEdge, colour: readonly number[]): void {
  const [r, g, b] = colour
  const ey = row.y - edge.y
  for (let i = 0; i < row.n; i++) {
    const ex = row.x + i * row.step - edge.x
    const e = Math.sqrt(ex * ex + ey * ey)
    const at = e / edgeAt(edge, ex / (e || 1), ey / (e || 1))
    if (at < 1) {
      const thin = 1 - at * at
      const h = halo * thin * Math.sqrt(thin) * mix(EDGE.inside, 1, smooth(0, EDGE.full, at))
      sum[3 * i] += r * h
      sum[3 * i + 1] += g * h
      sum[3 * i + 2] += b * h
    }
  }
}

/* A shape made ready to be read: its plane in radii, and how strongly the clouds cut it. */
interface Shape {
  table: BodyTable
  map: PlaneMap
  weight: number
  wisps: number
  /* How its light is gathered to the middle, and how far that holds. */
  gather: Gather
  gathered: number
}

function shapeOf(layer: BodyLayer, turn: number): Shape {
  const { spec, table, weight } = layer
  const ball = spec.disc <= 0 && spec.clump <= 0
  return { table, weight, map: planeMapOf(layer, 1, turn, 1), wisps: ball ? WISP.ball : 1, gather: ball ? GATHER_BALL : GATHER_YOUNG, gathered: ball ? 1 : Math.min(1, spec.clump * 1.5) }
}

/* The form's own light, `gain` strong: what turns with it and what does not. */
function formRow({ table, map: m, gather, gathered }: Shape, gain: number): void {
  const { cells, ball, ballReach } = table
  const [warm, mid, cool] = ball
  const half = BODY_TABLE / 2
  const dy = row.y
  for (let i = 0; i < row.n; i++) {
    const dx = row.x + i * row.step
    const d = Math.sqrt(dx * dx + dy * dy)
    if (d >= EXTENT) {
      continue
    }
    const near = mix(1, mix(gather.out, gather.core, Math.exp((-d * d) / (gather.wide * gather.wide))), gathered)
    const core = gain * near * mix(GAS.coreKeep, 1, smooth(0, GAS.coreAt, d))
    readColour(cells, (dx * m.ax + dy * m.ay) * TABLE_SCALE + half, (dx * m.bx + dy * m.by) * TABLE_SCALE + half, three)
    const x = (dx * m.ca + dy * m.sa) * TABLE_SCALE
    const y = ((dy * m.ca - dx * m.sa) / m.qb) * TABLE_SCALE
    const still = x * x + y * y < ballReach * ballReach ? readTable(cells, x + half, y + half, 3) : 0
    light[3 * i] = core * (three[0] + warm * still)
    light[3 * i + 1] = core * (three[1] + mid * still)
    light[3 * i + 2] = core * (three[2] + cool * still)
  }
}

function crowdRow(crowd: Crowd, gain: number, colour: readonly number[]): void {
  const [r, g, b] = colour
  for (let i = 0; i < row.n; i++) {
    const stars = gain * crowdAt(crowd, row.x + i * row.step, row.y)
    light[3 * i] += r * stars
    light[3 * i + 1] += g * stars
    light[3 * i + 2] += b * stars
  }
}

/* Cuts the shape's light by the clouds and adds it to the row. Tiles of clouds of two sizes show at a time, 2 ** level a radius and twice as many, `finer` of the second; each lies on a turn of its own. */
function cloudRow({ map: m, wisps }: Shape, level: number, finer: number): void {
  const wide = 2 ** level
  const wc = Math.cos(level * TILE_TURN) * wide
  const ws = Math.sin(level * TILE_TURN) * wide
  const sc = Math.cos((level + 1) * TILE_TURN) * wide * 2
  const ss = Math.sin((level + 1) * TILE_TURN) * wide * 2
  const dy = row.y
  for (let i = 0; i < row.n; i++) {
    const o = 3 * i
    if (light[o] + light[o + 1] + light[o + 2] < 0.001) {
      continue
    }
    const dx = row.x + i * row.step
    const a = dx * m.ax + dy * m.ay
    const c = dx * m.bx + dy * m.by
    const wisp = wispAt(a * wc - c * ws, a * ws + c * wc) * (1 - finer) + wispAt(a * sc - c * ss, a * ss + c * sc) * finer
    const cloud = mix(1, wisp, wisps * smooth(WISP.middle[0], WISP.middle[1], Math.sqrt(dx * dx + dy * dy)))
    sum[o] += light[o] * cloud
    sum[o + 1] += light[o + 1] * cloud
    sum[o + 2] += light[o + 2] * cloud
  }
}

/* The colour of the light round a galaxy: its own, warmer the older it is. */
function haloColour(layers: readonly BodyLayer[]): readonly number[] {
  const out = [0, 0, 0]
  let all = 0
  for (const { spec, weight } of layers) {
    const blue = blueOf(spec)
    const warm = spec.shape.old === 1 ? GAS_DEEP : GAS_OLD
    for (let k = 0; k < 3; k++) {
      out[k] += weight * mix(warm[k], GAS_YOUNG[k], blue)
    }
    all += weight
  }
  return all > 0 ? out.map((v) => v / all) : out
}

export const blueOf = (spec: GalaxySpec): number => spec.disc * spec.life * 0.7 + spec.clump * 0.8
