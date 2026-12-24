import { hash32 } from '../../sim/rng'
import { bayer } from '../dither'
import type { MarkBrush, MarkCells } from './markLayer'
import { smooth, type MarkPlace } from './markPlace'
import { noiseAt } from './noiseSheet'
import { DUST_AWAY_INKS, DUST_CLUMPS, DUST_FRAY, DUST_OVER_INKS, DUST_ROCKS, DUST_STEP, DUST_TORN, ROCK_AWAY_INKS, ROCK_OVER_INKS, WORLD_DUST } from './rare.constants'

const UNIT = 1 / 4294967296
const { span } = WORLD_DUST
const [SMALL_FROM, SMALL_TO, SMALL_LEAST] = WORLD_DUST.small

/* Where the steps of each kind begin. */
const AWAY = DUST_OVER_INKS.length
const ROCK_OVER = AWAY + DUST_AWAY_INKS.length
const ROCK_AWAY = ROCK_OVER + ROCK_OVER_INKS.length

/* A bell curve by the square of the way from its middle, up to BELL_TO. */
const BELL_TO = 6
const BELL_STEPS = 512
const bell = Float32Array.from({ length: BELL_STEPS + 1 }, (_, i) => Math.exp((-i / BELL_STEPS) * BELL_TO))
const bellAt = (square: number): number => (square >= BELL_TO ? 0 : bell[(square * (BELL_STEPS / BELL_TO)) | 0])

const placeOf = (id: number): number => hash32(id, WORLD_DUST.salt) * UNIT
const leanOf = (id: number): number => ((hash32(id, WORLD_DUST.salt + 1) & 1) === 0 ? 1 : -1) * WORLD_DUST.lean

/* Where on its lap a clump is, in radii from the middle of the star's face, and how much of it shows: it comes and goes at the ends of the lane. */
function alongOf(at: number, id: number, time: number): number {
  const lap = at + placeOf(id) + time / WORLD_DUST.lap
  return (lap - Math.floor(lap) - 0.5) * span
}
const shownOf = (along: number, reach = span / 2): number => 1 - smooth(reach - WORLD_DUST.ends, reach, Math.abs(along))

/* The share of the star's light the dust before it hides now. */
export function dustDim(id: number, strength: number, time: number): number {
  let over = 0
  for (const [at, wide, long, weight] of DUST_CLUMPS) {
    const from = alongOf(at, id, time)
    over += weight * wide * Math.exp(-((from / (1 + long * 0.5)) ** 2))
  }
  return Math.min(WORLD_DUST.hides, over * WORLD_DUST.hides * 2) * strength
}

const clumpsAt = (id: number, time: number): { along: number; wide: number; long: number; weight: number }[] =>
  DUST_CLUMPS.map(([place, wide, long, weight]) => {
    const along = alongOf(place, id, time)
    return { along, wide, long, weight: weight * shownOf(along) }
  })

function paintDust(cells: MarkCells, from: number, to: number, at: MarkPlace, _job: null, time: number): void {
  const { x: cx, y: cy, r, id } = at
  const { left, top, width, data } = cells
  const lean = leanOf(id)
  const [cos, sin] = [Math.cos(lean), Math.sin(lean)]
  const clumps = clumpsAt(id, time)
  const flown = (time / WORLD_DUST.lap) * span
  const seed = hash32(id, WORLD_DUST.salt + 2) & 255
  const gain = at.dim
  /* From afar the lane is cut short on both sides of its sun, and what passes before it stays. */
  const reach = (span / 2) * at.open
  const over = WORLD_DUST.over * (SMALL_LEAST + (1 - SMALL_LEAST) * smooth(SMALL_FROM, SMALL_TO, r))
  const heapAt = (u: number, v: number): number => {
    let mass = 0
    for (let c = 0; c < clumps.length; c++) {
      const { along, wide, long, weight } = clumps[c]
      const p = (u - along) / (u < along ? long : wide * 0.8)
      const head = bellAt(p * p)
      if (head > 0) {
        const across = v / (wide * (0.45 + 0.65 * head))
        mass += weight * head * bellAt(across * across)
      }
    }
    return mass
  }
  const acrossOf = (u: number, dx: number, dy: number): number => dy * cos - dx * sin - WORLD_DUST.bend * u * u + WORLD_DUST.low
  const step = Math.max(1, Math.min(DUST_STEP.most, Math.floor(r / DUST_STEP.perPx)))
  for (let y = top + from; y < top + to; y++) {
    const dy = (y + 0.5 - cy) / r
    let [heap, slope, next] = [0, 0, left]
    for (let x = left; x < left + width; x++) {
      const dx = (x + 0.5 - cx) / r
      const u = dx * cos + dy * sin
      const v = acrossOf(u, dx, dy)
      if (x === next) {
        const far = dx + step / r
        const uFar = far * cos + dy * sin
        heap = x === left ? heapAt(u, v) : heap + slope
        slope = (heapAt(uFar, acrossOf(uFar, far, dy)) - heap) / step
        next = x + step
      } else {
        heap += slope
      }
      const mass = heap
      if (Math.abs(v) > 1) {
        continue
      }
      const thin = DUST_TORN.lane * bellAt((v * DUST_TORN.thin) ** 2)
      if (mass + thin < 0.01) {
        continue
      }
      const gas = u - flown
      const fray = mass > 0.05 ? DUST_FRAY.deep * (noiseAt(gas * DUST_FRAY.along, v * DUST_FRAY.across + seed) - 0.5) : 0
      const torn = mass < 0.01 ? 0 : DUST_TORN.least + DUST_TORN.more * smooth(DUST_TORN.from, DUST_TORN.to, noiseAt(gas * DUST_TORN.along + seed, v * DUST_TORN.across) + fray)
      const lane = thin < 0.01 ? 0 : thin * noiseAt(gas * DUST_TORN.laneAlong, v * DUST_TORN.laneAcross + seed)
      const dust = (mass * torn + lane) * gain * shownOf(u, reach)
      const o = (y - top) * width + x - left
      const d = Math.sqrt(dx * dx + dy * dy)
      if (d < 1) {
        const k = Math.min(DUST_OVER_INKS.length, Math.floor((dust - WORLD_DUST.faint) * over + 1 - bayer(x, y))) - 1
        if (k >= 0) {
          data[o] = k + 1
        }
        continue
      }
      const lit = 0.45 + 0.75 * Math.exp((1 - d) * 1.3)
      const k = Math.min(DUST_AWAY_INKS.length, Math.floor(Math.min(1, dust) * lit * WORLD_DUST.away + 1 - bayer(x, y))) - 1
      if (k >= 0) {
        data[o] = AWAY + k + 1
      }
    }
  }
}

function layRocks(cells: MarkCells, { x: cx, y: cy, r, id, dim }: MarkPlace, _job: null, time: number): void {
  if (r < DUST_ROCKS.fromPx) {
    return
  }
  const { left, top, width, height, data } = cells
  const [cos, sin] = [Math.cos(leanOf(id)), Math.sin(leanOf(id))]
  const clumps = clumpsAt(id, time)
  const part = (k: number, salt: number): number => hash32(hash32(id, k), WORLD_DUST.salt + salt) * UNIT
  for (let k = 0; k < DUST_ROCKS.count; k++) {
    const clump = clumps[k % clumps.length]
    if (part(k, 3) > dim * Math.min(1, clump.weight * 1.4)) {
      continue
    }
    const u = clump.along - DUST_ROCKS.back * part(k, 4) + DUST_ROCKS.ahead * part(k, 5)
    const v = (part(k, 6) - 0.5) * DUST_ROCKS.spread + WORLD_DUST.bend * u * u - WORLD_DUST.low
    const size = Math.max(0.6, (DUST_ROCKS.least + DUST_ROCKS.more * part(k, 7) ** DUST_ROCKS.small) * r)
    const x = cx + (u * cos - v * sin) * r
    const y = cy + (u * sin + v * cos) * r
    const over = Math.hypot(x - cx, y - cy) < r
    const toSun = Math.atan2(cy - y, cx - x)
    const corners = Array.from({ length: DUST_ROCKS.corners }, (_, c) => 1 - DUST_ROCKS.chipped * part(k, 10 + c))
    for (let py = Math.max(top, Math.floor(y - size)); py <= Math.min(top + height - 1, y + size); py++) {
      for (let px = Math.max(left, Math.floor(x - size)); px <= Math.min(left + width - 1, x + size); px++) {
        const [ex, ey] = [(px + 0.5 - x) / size, (py + 0.5 - y) / size]
        const angle = Math.atan2(ey, ex)
        const turn = (angle / Math.PI / 2 + 1) * DUST_ROCKS.corners
        const face = Math.floor(turn) % DUST_ROCKS.corners
        const edge = corners[face] + (corners[(face + 1) % DUST_ROCKS.corners] - corners[face]) * (turn % 1)
        const out = Math.hypot(ex, ey) / edge
        if (out > 1) {
          continue
        }
        data[(py - top) * width + px - left] = 1 + (over ? ROCK_OVER + (out > DUST_ROCKS.rim && size > 2 ? 1 : 0) : ROCK_AWAY + rockLight(face, angle - toSun, out))
      }
    }
  }
}

/* Each face of a rock is one tone, by how much it looks to the sun. */
function rockLight(face: number, off: number, out: number): number {
  const facing = Math.cos(off) * out + 0.3 + ((face * 5) % 3) * 0.12
  return facing > 0.95 ? 2 : facing > 0.3 ? 1 : 0
}

/* The dust and rubble of a struck world, strung along its path: dark before its sun's face, lit beside it. Drawn over the star. */
export const DUST_BRUSH: MarkBrush<null> = {
  slot: 4,
  inks: [...DUST_OVER_INKS, ...DUST_AWAY_INKS, ...ROCK_OVER_INKS, ...ROCK_AWAY_INKS],
  light: () => 0,
  through: (k) => (k < AWAY ? 1 / (1.6 + k) : k < ROCK_OVER ? 1 : 0),
  wide: span / 2,
  tall: WORLD_DUST.tall,
  keepsTall: true,
  least: WORLD_DUST.far,
  pace: span / WORLD_DUST.lap,
  paint: paintDust,
  finish: layRocks,
}
