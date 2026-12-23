import { hash32 } from '../sim/rng'
import { C } from './palette'
import { eachBallPixel, type Ball } from './starBall'
import { ACROSS, ASLANT, CORNER_RAYS, DRESSED_FROM_PX, FLARES, GROW_STEPS, ORANGE_FROM, RAYS_PX, SALT, SEEDS, SPIKE_INKS, SPOT_PLACE, SPIKE_PX, STREAMER_INKS, STREAMER_PX, STREAMERS_FROM, WORN_STEPS } from './star.constants'
import { emptySprite, put, putUnder, SpriteBook, type Sprite } from './starSprite'

const UNIT = 1 / 4294967296

const part = (seed: number, salt: number): number => hash32(seed, salt) * UNIT

/* One group of spots off the middle, on the seed's side: never two side by side, which reads as a face. */
function spots(s: Sprite, r: number, seed: number, size: number): void {
  const a = part(seed, SALT.spot) * 2 * Math.PI
  const x = Math.round(Math.cos(a) * r * SPOT_PLACE.out)
  const y = Math.round(Math.sin(a) * r * SPOT_PLACE.out)
  put(s, x, y, size > 1 ? C.maroon : C.starDeepRed)
  if (size > 1) {
    put(s, x + 1, y, C.rust)
    put(s, x, y + 1, C.maroon)
    if (r > SPOT_PLACE.wideFrom) {
      put(s, x + 1, y + 1, C.rust)
    }
  }
}

/* Short streamers round a star like the Sun, four longer spikes on a blue one. */
function rays(s: Sprite, r: number, blue: boolean, grow: number, worn: number): void {
  const { still, grow: more } = blue ? SPIKE_PX : STREAMER_PX
  const length = Math.round((still + more * grow) * worn)
  const inks = blue ? SPIKE_INKS : STREAMER_INKS
  const edge = Math.floor(r)
  for (let k = 1; k <= length; k++) {
    const ink = inks[Math.min(3, Math.floor(((k - 1) / length) * 4))]
    ACROSS.forEach(([a, b]) => putUnder(s, a * (edge + k), b * (edge + k), ink))
  }
  const corner = Math.round(r * CORNER_RAYS.out) + 1
  for (let k = 0; blue && k < Math.round((CORNER_RAYS.still + grow * CORNER_RAYS.grow) * worn); k++) {
    ASLANT.forEach(([a, b]) => putUnder(s, a * (corner + k), b * (corner + k), k === 0 ? C.starBlue : C.steel))
  }
}

/* A cooler star does not twinkle, it flares: two or three low arches at the edge. */
function flares(s: Sprite, r: number, orange: boolean, seed: number, grow: number): void {
  const [near, far] = orange ? [C.starRed, C.starDeepRed] : [C.starDeepRed, C.maroon]
  const count = orange ? FLARES.orange : FLARES.red
  for (let k = 0; k < count; k++) {
    const a = ((k + FLARES.spread * part(seed, SALT.flare + k)) / count) * 2 * Math.PI
    const half = (FLARES.half + FLARES.vary * part(seed, SALT.arch + k) + FLARES.grow * grow) / r
    for (let j = -half; j <= half + 0.01; j += FLARES.step / r) {
      const up = r + FLARES.out + FLARES.rise * grow * (1 - Math.abs(j / half))
      putUnder(s, Math.round(Math.cos(a + j) * up), Math.round(Math.sin(a + j) * up), Math.abs(j) < half * FLARES.near ? near : far)
    }
  }
}

const book = new SpriteBook()

/* What a star wears: its spots (0 to 2), the step of its twinkle (0 to GROW_STEPS) and how much of its rays is left past Z0 (WORN_STEPS on the map). */
export function starSprite(ball: Ball, r: number, id: number, spotted: number, twinkle: number, worn: number): Sprite {
  const dressed = r >= DRESSED_FROM_PX
  const rayed = ball.blue || ball.pos > STREAMERS_FROM
  const marks = dressed ? spotted : 0
  const left = dressed && rayed ? worn : 0
  const grow = dressed && worn === WORN_STEPS ? twinkle : 0
  const pos = Math.round(ball.pos * 4)
  const seed = marks > 0 || (grow > 0 && !rayed) ? id % SEEDS : 0
  const halves = Math.round(r * 2)
  const body = (pos * 2 + (ball.blue ? 1 : 0)) * 32 + halves
  const key = (((body * SEEDS + seed) * 3 + marks) * (GROW_STEPS + 1) + grow) * (WORN_STEPS + 1) + left
  return book.get(key) ?? book.keep(key, bake({ pos: pos / 4, blue: ball.blue }, halves / 2, seed, marks, grow / GROW_STEPS, left / WORN_STEPS))
}

function bake(ball: Ball, r: number, seed: number, spotted: number, grow: number, left: number): Sprite {
  const s = emptySprite(Math.ceil(r) + (r >= DRESSED_FROM_PX ? RAYS_PX : 0))
  eachBallPixel(ball, r, -s.reach, s.reach, -s.reach, s.reach, (x, y, ink) => put(s, x, y, ink))
  if (spotted > 0) {
    spots(s, r, seed, spotted)
  }
  if (left > 0) {
    rays(s, r, ball.blue, grow, left)
  } else if (grow > 0) {
    flares(s, r, ball.pos > ORANGE_FROM, seed, grow)
  }
  return s
}
