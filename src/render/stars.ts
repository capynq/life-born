import type { Framebuffer } from './framebuffer'
import { bayer } from './dither'
import { C, RAMP } from './palette'
import { whiteDwarfTempK } from './closeRemnant'
import { drawGiantBall } from './giantBall'
import { DWARF_HALO, DWARF_LOOKS, GIANT_HALO, HALO, POINT_BELOW_PX, SMALLEST_DISC_PX, SPRITE_MAX_PX, TWINKLE, WORN_STEPS, WORN_TO, YOUNG } from './star.constants'
import { isBlue, paintBall, paintFlatBall, type Ball } from './starBall'
import { starSprite } from './starDress'
import { emitHalo } from './starGlow'
import { isBrownDwarf } from '../systems/rareStars'
import { drawBrownDwarf } from './brownDwarf'
import type { StarMarks } from './rare/markBook'
import { smooth } from './rare/markPlace'
import { FLATTENS_BY, SOOT_LIGHT, SOOT_REDDENS } from './rare/rare.constants'
import { flatLookOf } from './closeStarLook'
import { StillSprites } from './stillSprite'
import { drawnRadius } from './starSize'
import { blit } from './starSprite'
import { boilOf, growStep, livedTime, motionStill, twinkleWave } from './starTime'
import { dwarfLookOf, dwarfSprite } from './smallBodies'

export { motionStill, setTwinkleStill, twinkleAngle, twinkleWave } from './starTime'

const TONE_MASSES = [1, 3, 12, 40, 150]
const TONE_VALUES = [0, 0.3, 0.55, 0.8, 1]
const TONE_LOG_MASSES = TONE_MASSES.map((mass) => Math.log10(mass))
const FAR_TONE_FLOOR = 0.34
const STILL_S = 1.1
export const GIANT_TONE = 0.12
/* What black holes and the plates of a swarm are sized from; a bare star has its own size by its mass (starSize.ts). */
export const STAR_CORE_CAP_PX = 5
export const GIANT_CORE_CAP_PX = 2 * STAR_CORE_CAP_PX

export function starTone(mass: number): number {
  const x = Math.log10(Math.max(mass, 1))
  const last = TONE_LOG_MASSES.length - 1
  if (x <= TONE_LOG_MASSES[0]) {
    return TONE_VALUES[0]
  }
  for (let k = 1; k <= last; k++) {
    if (x <= TONE_LOG_MASSES[k]) {
      const t = (x - TONE_LOG_MASSES[k - 1]) / (TONE_LOG_MASSES[k] - TONE_LOG_MASSES[k - 1])
      return TONE_VALUES[k - 1] + t * (TONE_VALUES[k] - TONE_VALUES[k - 1])
    }
  }
  return TONE_VALUES[last]
}

/* A star's radius up to Z0: what its size in the world gives at this zoom, up to its own size (starSizeAt). Without one, what the plates of a swarm hold. */
export function starCorePx(radiusPx: number, size: number = STAR_CORE_CAP_PX): number {
  return Math.max(1, Math.min(radiusPx, size))
}

/* The clock of everything else that turns by itself: the wall clock less the paused seconds, or one fixed moment when the player asked for less motion. */
export function motionTime(realTime: number): number {
  return motionStill() ? STILL_S : livedTime(realTime)
}

export function toneInk(tone: number): number {
  return RAMP.star[Math.round(Math.min(1, Math.max(0, tone)) * (RAMP.star.length - 1))]
}

/* How a star is dressed: the size of its spots (0 to 2), how far it has gathered (starSize.ts), and the share of its rays that is out. */
export interface StarDress {
  spotted: number
  gathered: number
  rays: number
  /* What a rare star wears (rare/markBook.ts). */
  marks?: Readonly<StarMarks> | undefined
}

const GROWN: StarDress = { spotted: 0, gathered: 1, rays: 1 }

const flattened = new StillSprites()
const shown: Ball = { pos: 0, blue: false }

function ballOf(tone: number, mass: number, gathered: number): Ball {
  const own = tone * (RAMP.star.length - 1)
  const young = Math.min(own, YOUNG.ink)
  shown.pos = young + (own - young) * gathered
  shown.blue = gathered >= 1 && isBlue(mass)
  return shown
}

/* A star with a disc of `core` px, times `grow` past Z0. `haloDim` and `lift` serve the wide view: a star there keeps its point at full strength, its halo thinned to `haloDim`, and a faint (red) star lifted toward orange by `lift` so an old galaxy's core still reads as star light. `glow` is the share of its halo that gets past a swarm's plates (1: no swarm), and a swarmed star has no rays. */
export function drawStar(
  fb: Framebuffer,
  sx: number,
  sy: number,
  core: number,
  mass: number,
  realTime: number,
  id: number,
  dim = 1,
  haloMass = mass,
  grow = 1,
  haloDim = dim,
  lift = 0,
  glow = 1,
  dress: StarDress = GROWN,
): void {
  if (isBrownDwarf(mass)) {
    drawBrownDwarf(fb, sx, sy, core * grow, id, dim, haloDim * glow)
    return
  }
  const wave = twinkleWave(id, realTime)
  const own = starTone(mass)
  const tone = own + Math.max(0, FAR_TONE_FLOOR - own) * lift
  const ball = ballOf(tone, mass, dress.gathered)
  const ink = toneInk(ball.pos / (RAMP.star.length - 1))
  const r = core * grow
  const flat = dress.marks === undefined ? 0 : smooth(0, FLATTENS_BY, dress.marks.disc)
  if (r < POINT_BELOW_PX) {
    const px = Math.round(sx)
    const py = Math.round(sy)
    if (dim >= 1 || dim > bayer(px, py)) {
      fb.set(px, py, ink)
    }
  } else if (r > SPRITE_MAX_PX) {
    if (flat < 1) {
      paintBall(fb, sx, sy, r, ball, dim * Math.min(1, 2 - 2 * flat))
    }
    if (flat > 0) {
      const { oblate, lean = 0 } = flatLookOf(id, mass, dress.marks?.oblate ?? 0)
      paintFlatBall(fb, sx, sy, r, ball, 1 + oblate, lean, dim * Math.min(1, 2 * flat))
    }
  } else {
    if (flat < 1) {
      const worn = glow < 1 ? 0 : Math.round(dress.rays * Math.min(1, Math.max(0, (WORN_TO - grow) / (WORN_TO - 1))) * WORN_STEPS)
      blit(fb, sx, sy, starSprite(ball, drawnRadius(r), id, dress.spotted, growStep(wave), worn), dim * Math.min(1, 2 - 2 * flat))
    }
    if (flat > 0) {
      blit(fb, sx, sy, flattened.of(flatLookOf(id, mass, dress.marks?.oblate ?? 0), drawnRadius(r)), dim * Math.min(1, 2 * flat))
    }
  }
  const light = (HALO.massBase + HALO.massGain * Math.log10(1 + haloMass)) * haloDim * glow * (1 + TWINKLE.halo * wave)
  emitHalo(fb, sx, sy, HALO.base + HALO.perPx * Math.min(core, HALO.full) + Math.max(0, core - HALO.full), ink, light)
}

/* A giant with a disc of `core` px, times `grow` past Z0. */
export function drawGiant(fb: Framebuffer, sx: number, sy: number, core: number, realTime: number, id: number, dim = 1, grow = 1, glow = 1, marks?: Readonly<StarMarks>): void {
  const soot = marks === undefined ? 0 : smooth(SOOT_REDDENS[0], SOOT_REDDENS[1], marks.soot)
  drawGiantBall(fb, sx, sy, core * grow, id, boilOf(id, realTime), dim, soot)
  const px = GIANT_HALO.base + GIANT_HALO.perPx * core
  const light = GIANT_HALO.strength * dim * glow
  if (soot < 1) {
    emitHalo(fb, sx, sy, px, C.starOrange, light * (1 - soot))
  }
  if (soot > 0) {
    emitHalo(fb, sx, sy, px, C.starRed, light * soot * SOOT_LIGHT)
  }
}

/* A white dwarf in the colour of its heat, as a disc past Z0. */
export function drawWhiteDwarf(fb: Framebuffer, sx: number, sy: number, age = 0, grow = 1): void {
  const look = dwarfLookOf(whiteDwarfTempK(age))
  emitHalo(fb, sx, sy, DWARF_HALO.px, DWARF_LOOKS[look].halo, DWARF_HALO.strength)
  blit(fb, sx, sy, dwarfSprite(look))
  if (grow > SMALLEST_DISC_PX) {
    paintBall(fb, sx, sy, grow, DWARF_LOOKS[look].ball)
  }
}
