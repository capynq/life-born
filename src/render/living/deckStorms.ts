import type { Surface } from '../../surface/types'
import { BAYER4 } from '../dither'
import { DRIFT_REACH, DRIFT_ROWS, DRIFT_RUN_S, OVAL_LONG } from '../relief/deck.constants'
import { driftOf } from '../relief/deckDrift'
import { deckPlanOf, toneOf, type Oval } from '../relief/deckPlan'
import { ramp01, TAU, unit } from '../relief/groundGrid'
import { DECK_ROW, NIGHT_AT as NIGHT_COLUMN, RAMP_ROW, RAMP_STEPS } from '../relief/materials.constants'
import { DUSK_FROM, DUSK_TO, HAZE_Z, NIGHT_AT, NIGHT_WIDTH } from '../relief/reliefShade.constants'
import { DITHER, LEAN_REACH, LIGHT_BUCKETS, POWER } from '../relief/reliefTables'
import { FORM, OVAL, SALT, SPOTS } from './living.constants'
import { facePixel, newSpot, spotInto, type LivingFrame } from './livingFrame'
import type { StormForm } from './stormForm'

const { size: N } = FORM
const spot = newSpot()

/* A young storm of a giant as it stands now. */
export interface DeckSpot {
  key: number
  lon: number
  lat: number
  /* 0 to 1. */
  power: number
  tall: number
  long: number
}

interface Birth {
  key: number
  lon: number
  lat: number
  drift: number
}

/* The storms of one deck: its ovals, which last, and its young storms, one after another in each place, all from its seed and the clock. */
export class DeckStorms {
  readonly ovals: readonly Oval[]
  private readonly places: number
  private readonly births: { gen: number; birth: Birth | null }[] = []
  private readonly now: DeckSpot[] = []

  constructor(private readonly surface: Surface) {
    const plan = deckPlanOf(surface)
    this.ovals = plan.ovals
    this.places = plan.kind === 'gas' ? SPOTS.gas : plan.kind === 'hot' ? SPOTS.hot : plan.kind === 'ice' ? SPOTS.ice : 0
  }

  at(seconds: number): readonly DeckSpot[] {
    this.now.length = 0
    const { seed } = this.surface
    for (let place = 0; place < this.places; place++) {
      const clock = seconds / SPOTS.every + (place + 0.6 * unit(seed ^ SALT.deck, place)) / this.places
      const gen = Math.floor(clock)
      const age = ((clock - gen) * SPOTS.every) / SPOTS.life
      if (this.births[place]?.gen !== gen) {
        this.births[place] = { gen, birth: this.born(place, gen) }
      }
      const { birth } = this.births[place]
      if (age >= 1 || birth === null) {
        continue
      }
      const power = ramp01(0, SPOTS.grows, age) * ramp01(1, 1 - SPOTS.fades, age)
      this.now.push({
        key: birth.key,
        lon: birth.lon - birth.drift * age * SPOTS.life,
        lat: birth.lat,
        power,
        tall: SPOTS.small + (SPOTS.tall - SPOTS.small) * ramp01(0, 0.5, age),
        long: SPOTS.long + (SPOTS.longer - SPOTS.long) * age,
      })
    }
    return this.now
  }

  /* Away from the ovals and in winds of its own. Each place has a belt of latitudes to itself, so no storm need know of another and any moment can be told by itself. */
  private born(place: number, gen: number): Birth | null {
    const key = (Math.imul(this.surface.seed ^ SALT.deck, 31) + place * 7919 + gen * 104729) | 0
    const belt = (2 * SPOTS.within) / this.places
    const room = belt - 2 * SPOTS.apart * SPOTS.tall
    for (let k = 0; k < SPOTS.tries; k++) {
      const lat = SPOTS.within - belt * (place + 0.5) + room * (unit(key, 2 * k) - 0.5)
      const lon = unit(key, 2 * k + 1) * TAU - Math.PI
      const clear = this.ovals.every((o) => Math.abs(lat - o.lat) > o.r * SPOTS.clear + SPOTS.tall)
      if (clear) {
        const winds = driftOf(this.surface)
        const row = Math.min(DRIFT_ROWS - 1, Math.floor((0.5 - lat / Math.PI) * DRIFT_ROWS))
        return { key, lon, lat, drift: (winds[row] * DRIFT_REACH * TAU) / DRIFT_RUN_S }
      }
    }
    return null
  }
}

/* The colour of a deck's tone in the light that falls there: as relief/deckShade.ts paints it. */
function deckInk(ramps: Uint8Array, gain: number, haze: number, tone: number, lit: number, lean: number, z: number, bayerAt: number): number {
  const row = (DECK_ROW + toneOf(tone)) * RAMP_ROW
  if (lit <= DUSK_FROM) {
    return ramps[row + NIGHT_COLUMN]
  }
  let bright = POWER[((lit - lean + LEAN_REACH) * LIGHT_BUCKETS) | 0] * gain
  if (lit < DUSK_TO) {
    bright *= (lit - DUSK_FROM) / (DUSK_TO - DUSK_FROM)
  }
  if (z < HAZE_Z && lit > 0) {
    bright += (HAZE_Z - z) * haze * lit
  }
  const step = (bright + DITHER[bayerAt]) | 0
  if (step === 0 && lit < NIGHT_AT && BAYER4[bayerAt] > (lit + NIGHT_WIDTH - NIGHT_AT) / NIGHT_WIDTH) {
    return ramps[row + NIGHT_COLUMN]
  }
  return ramps[row + Math.min(RAMP_STEPS - 1, step)]
}

type Paint = (a: number, b: number, bayer: number) => number

let slope = 0

/* Every pixel of an oval patch of the deck, in shares of its reach along the lane and across it: `paint` names its tone, or less than nothing to leave it, and sets how it leans to the light. */
function patch(f: LivingFrame, lon: number, lat: number, long: number, tall: number, reach: number, paint: Paint): void {
  const { s, fb, buf, half, halfY, look } = f
  const { R, lx, ly, lz } = s
  spotInto(spot, s, lon, lat)
  if (spot.z < -long * reach) {
    return
  }
  const [{ ramps, gain }] = look.sides
  const haze = look.air?.haze ?? 0
  const { u: cu, v: cv, z: cz, eu, ev, ez, nu, nv, nz } = spot
  const wide = Math.hypot(eu * long, nu * tall) * reach * R + 1
  const high = Math.hypot(ev * long, nv * tall) * reach * R + 1
  const perLong = 1 / long
  const perTall = 1 / tall
  const reach2 = reach * reach
  const midX = Math.round(half + cu * R - 0.5)
  const midY = Math.round(halfY - cv * R - 0.5)
  const top = Math.max(0, -f.iy, Math.floor(midY - high))
  const foot = Math.min(buf.size - 1, fb.height - 1 - f.iy, midY + high)
  const left = Math.max(0, -f.ix, Math.floor(midX - wide))
  const right = Math.min(buf.size - 1, fb.width - 1 - f.ix, midX + wide)
  for (let py = top; py <= foot; py++) {
    const v = (halfY - py - 0.5) / R
    const room = 1 - v * v
    if (room <= 0) {
      continue
    }
    const va = v * ev
    const vb = v * nv
    const cover = py * buf.stride
    const row = (py + f.iy) * fb.width + f.ix
    for (let px = left; px <= right; px++) {
      const u = (px + 0.5 - half) / R
      const z2 = room - u * u
      if (z2 <= 0) {
        continue
      }
      const z = Math.sqrt(z2)
      const a = (u * eu + va + z * ez) * perLong
      const b = (u * nu + vb + z * nz) * perTall
      if (a * a + b * b >= reach2 || u * cu + v * cv + z * cz <= 0) {
        continue
      }
      const at = (((py - midY) & 3) << 2) | ((px - midX) & 3)
      slope = 0
      const tone = paint(a, b, BAYER4[at])
      if (tone < 0 || buf.cover[cover + px] === 0 || (s.ringOn && facePixel(f, px, py, u, v, z) < 0)) {
        continue
      }
      fb.pixels[row + px] = deckInk(ramps, gain, haze, tone, u * lx + v * ly + z * lz, slope, z, at)
    }
  }
}

/* Squared, so that a root is taken only at the rim and in the still middle: the ovals are the dearest part of a giant. */
const SOLID2 = OVAL.solid * OVAL.solid
const CALM2 = OVAL.calm * OVAL.calm

/* The heart of an oval, turning in its collar: its own tone in a few broken streaks wound round its middle. */
export function drawOval(f: LivingFrame, o: Oval, swirl: StormForm): void {
  if (o.r * f.s.R < OVAL.leastPx) {
    return
  }
  const turn = (f.seconds * TAU) / OVAL.turnS + o.lon * 9
  const co = Math.cos(turn)
  const si = Math.sin(turn)
  const dark = o.tone > 0.45 ? 1 : -1
  patch(f, o.lon, o.lat, o.r * OVAL_LONG, o.r, OVAL.to, (a, b, bayer) => {
    const d2 = a * a + b * b
    if (d2 > SOLID2 && ramp01(OVAL.to, OVAL.solid, Math.sqrt(d2)) <= bayer) {
      return -1
    }
    const y = b * o.turn
    const at = (((1 - y * co + a * si) * 0.5 * N) | 0) * N + (((a * co + y * si + 1) * 0.5 * N) | 0)
    const streak = 2 * (swirl.thick[at] / 127.5 - 1)
    slope = streak * 0.1
    return Math.min(0.99, Math.max(0, o.tone - dark * OVAL.streaks * (0.2 + 0.5 * streak) * (d2 < CALM2 ? Math.sqrt(d2 / CALM2) : 1)))
  })
}

/* A young storm: heaped white cloud with a ragged wake down the lane. */
export function drawSpot(f: LivingFrame, storm: DeckSpot, form: StormForm): void {
  const { long, tall, power } = storm
  patch(f, storm.lon, storm.lat, tall * long, tall, 1, (a, b, bayer) => {
    const r2 = a * a + b * b
    const at = Math.min(N - 1, ((1 - b * 0.8) * 0.5 * N) | 0) * N + Math.min(N - 1, ((a * 0.8 + 1) * 0.5 * N) | 0)
    const heap = 1 - r2 + 0.55 * (form.thick[at] / 255 - 0.5) - (1 - power)
    slope = (a * 0.25 + b * 0.2) * power
    return heap > SPOTS.edge * bayer ? Math.max(0, SPOTS.wake * (0.8 - heap) * (a > 0 ? 1 : 0.4)) : -1
  })
}
