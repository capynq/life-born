import type { Rng } from '../../sim/rng'
import { C } from '../../render/palette'
import { STAGE } from '../../systems/civ/config'
import type { HomeKind } from '../shieldCharges.constants'
import { clothOf } from './clothes'
import { FACE_H as H, FACE_W as W } from './faces.constants'
import type { Paper } from './paper'
import { DUSK, ICE_BANDS, LAMP_INKS, NIGHT, PLANKTON_INKS, ROCKET, SKY_BANDS, STAR_INKS, SUN_INK, TOWER_ROWS } from './views.constants'

/* The view of home behind a people that lives there (LB-134): its land, sea, desert or the water under the ice, and what the people has built by now. Quiet, dark and flat, so the face comes first. */

interface Sight {
  paper: Paper
  rng: Rng
  mood: number
  sunX: number
}

const pick = (rng: Rng, inks: readonly number[]): number => inks[rng.int(0, inks.length)]
const fromTo = (rng: Rng, low: number, high: number): number => rng.int(low, high + 1)

function scatter({ paper, rng }: Sight, n: number, y0: number, y1: number, inks: readonly number[]): void {
  for (let k = 0; k < n; k++) {
    paper.put(rng.int(0, W), rng.int(y0, y1), pick(rng, inks))
  }
}

/* A line of hills, returned as the top row of each column; `crest` lights its edge. */
function hills({ paper, rng }: Sight, base: number, height: number, length: number, ink: number, crest = ink): number[] {
  const [a, b] = [rng.range(0, 6.3), rng.range(0, 6.3)]
  return Array.from({ length: W }, (_, x) => {
    const top = Math.round(base - height * (0.6 * Math.sin((x + 30) / length + a) + 0.4 * Math.sin((x + 30) / (length * 0.43) + b)))
    paper.block(x, top + 1, x, H - 1, ink)
    paper.put(x, top, crest)
    return top
  })
}

function land(sight: Sight, wild: boolean): number[] {
  const { paper, rng, mood, sunX } = sight
  paper.bands(SKY_BANDS.land[mood], 0, 40)
  if (mood === NIGHT) {
    scatter(sight, 9, 0, 20, STAR_INKS)
  }
  paper.disc(sunX, rng.range(8, 18), 4, SUN_INK.land[mood])
  hills(sight, 36, 5, 11, mood === DUSK ? C.maroon : C.indigo)
  const ground = hills(sight, 42, 3, 8, C.jungle, C.forest)
  for (let k = 0; wild && k < 6; k++) {
    const x = rng.int(0, W)
    const tall = fromTo(rng, 5, 8)
    for (let row = 0; row < tall; row++) {
      const half = Math.floor(row / 2.4)
      const y = ground[x] - tall + row + 2
      paper.block(x - half, y, x + half, y, C.taiga)
      paper.block(x - half, y, x - 1, y, C.jungle)
    }
  }
  return ground
}

function sea(sight: Sight): number[] {
  const { paper, rng, mood, sunX } = sight
  paper.bands(SKY_BANDS.sea[mood], 0, 34)
  if (mood !== 0) {
    scatter(sight, 8, 0, 16, STAR_INKS)
  }
  paper.disc(sunX, mood === DUSK ? 26 : 12, 4, SUN_INK.sea[mood])
  const shore = hills(sight, 33, 3, 7, C.taiga, C.jungle)
  paper.block(0, 34, W - 1, 37, C.ocean)
  paper.block(0, 38, W - 1, 45, C.oceanMid)
  paper.block(0, 46, W - 1, H - 1, C.oceanDeep)
  for (let k = 0; k < 18; k++) {
    const [x, y] = [rng.int(0, W), rng.int(35, 55)]
    paper.block(x, y, x + fromTo(rng, 1, 3), y, y < 42 ? C.oceanShallow : C.ocean)
  }
  for (let y = 34; y < 46; y += 2) {
    for (let x = -2; x <= 2; x++) {
      if ((y / 2 + x) % 3 !== 0) {
        paper.put(sunX + x, y, C.oceanShallow)
      }
    }
  }
  return shore
}

function desert(sight: Sight): number[] {
  const { paper, rng, mood, sunX } = sight
  paper.bands(SKY_BANDS.desert[mood], 0, 40)
  if (mood === NIGHT) {
    scatter(sight, 12, 0, 18, STAR_INKS)
  }
  paper.disc(sunX, 10, 4, SUN_INK.desert[mood])
  paper.disc(sunX + 8, 6, 2, C.starYellow)
  const [x, half] = [rng.int(0, W), fromTo(rng, 6, 10)]
  for (let y = 24; y < 44; y++) {
    const reach = half - (y < 27 ? 3 : 0) + Math.floor((y - 24) / 6)
    paper.block(x - reach, y, x + reach, y, C.maroon)
    paper.block(x - reach, y, x - Math.ceil(half / 3), y, C.rust)
  }
  hills(sight, 39, 3, 12, C.darkRock, C.ochre)
  return hills(sight, 45, 3, 9, C.ochre, C.desert)
}

function underIce(sight: Sight): number[] {
  const { paper, rng, mood } = sight
  paper.bands(ICE_BANDS, 0, H)
  for (let x = 0; x < W; x++) {
    const long = 3 + Math.abs(Math.sin(x * 0.5 + mood) * 4 + Math.sin(x * 1.7) * 3)
    for (let y = 0; y < long; y++) {
      paper.put(x, y, y > long - 2 ? C.cyan : y > long / 2 ? C.glacier : C.snow)
    }
  }
  const floor = hills(sight, 50, 3, 7, C.void, C.indigo)
  scatter(sight, 11, 14, 48, PLANKTON_INKS)
  const vent = rng.next() < 0.5 ? 5 : W - 6
  for (let y = 38; y < H; y++) {
    const half = 2 + Math.floor((y - 38) / 6)
    paper.block(vent - half, y, vent - 1, y, C.navy)
    paper.block(vent, y, vent + half, y, C.abyss)
  }
  paper.block(vent - 1, 37, vent, 38, C.starOrange)
  paper.put(vent, 38, C.starYellow)
  paper.put(vent, 35, C.steel)
  paper.put(vent + 1, 33, C.steel)
  return floor
}

const GROUNDS: Readonly<Record<HomeKind, (sight: Sight, wild: boolean) => number[]>> = { land, sea, desert, ice: underIce }

function village({ paper, rng }: Sight, ground: readonly number[]): void {
  for (let k = 0; k < 5; k++) {
    const x = Math.min(W - 1, Math.round(((k + 0.5) / 5) * W + rng.range(-2, 2)))
    const foot = Math.min(H - 12, ground[x]) + 1
    paper.block(x - 2, foot - 3, x + 2, foot, C.darkRock)
    paper.block(x - 2, foot - 3, x - 1, foot, C.rock)
    for (let row = 0; row < 3; row++) {
      paper.block(x - 3 + row, foot - 4 - row, x + 3 - row, foot - 4 - row, C.rust)
      paper.block(x - 3 + row, foot - 4 - row, x - 1, foot - 4 - row, C.ember)
    }
    paper.block(x, foot - 2, x, foot - 1, C.starYellow)
  }
}

function city({ paper, rng }: Sight): void {
  for (const { wall, foot, tall } of TOWER_ROWS) {
    for (let x = -2; x < W; ) {
      const wide = fromTo(rng, 4, 7)
      const top = foot - 6 - rng.int(0, tall - 8)
      paper.block(x, top, x + wide - 1, H - 1, wall)
      paper.block(x, top, x, H - 1, C.slate)
      for (let y = top + 2; y < H; y += 3) {
        for (let i = 1; i < wide - 1; i += 2) {
          if (rng.next() < 0.28) {
            paper.put(x + i, y, pick(rng, LAMP_INKS))
          }
        }
      }
      if (rng.next() < 0.3) {
        const mast = x + (wide >> 1)
        paper.block(mast, top - 2, mast, top - 1, C.slate)
        paper.put(mast, top - 3, C.starRed)
      }
      x += wide + rng.int(0, 3)
    }
  }
}

/* A rocket on its way up; under the ice it leaves through a hatch. */
function rocket({ paper, sunX }: Sight, ice: boolean): void {
  const x = sunX < W / 2 ? W - 9 : 8
  if (ice) {
    paper.block(x - 6, 0, x + 6, 10, C.white)
    paper.block(x - 5, 0, x + 5, 7, C.deep)
    paper.block(x - 4, 8, x + 4, 10, C.deep)
  }
  for (let y = ROCKET.smokeTop; y < ROCKET.smokeFoot; y++) {
    const half = 1 + Math.floor((y - ROCKET.smokeTop) / 9)
    paper.block(x - half, y, x + half, y, C.haze)
    paper.block(x - half, y, x - 1, y, C.mist)
  }
  ROCKET.rows.split(' ').forEach((row, k) => {
    ;[...row].forEach((sign, i) => paper.put(x + i - (row.length >> 1), ROCKET.top + k, ROCKET.inks[sign as keyof typeof ROCKET.inks]))
  })
}

function gardenDome({ paper, rng }: Sight, hue: number): void {
  const petals = clothOf(hue)
  for (let x = 0; x < W; x++) {
    const across = (x - W / 2) / (W / 2)
    const y = 2 + 20 * across * across
    paper.put(x, y, C.haze)
    paper.put(x, y + 1, C.steel)
    paper.block(x, 48 - (x % 5 === 2 ? 2 : x % 3 === 0 ? 1 : 0), x, H - 1, C.jungle)
  }
  for (let y = 4; y < 44; y++) {
    const spread = 15.4 * (1 + (y - 24) / 110)
    paper.put(W / 2 - spread, y, C.steel)
    paper.put(W / 2 + spread, y, C.steel)
  }
  for (let k = 0; k < 9; k++) {
    const [x, y] = [rng.int(0, W), rng.int(48, 54)]
    paper.put(x, y, petals[3])
    paper.put(x + 1, y, petals[4])
    paper.put(x, y - 1, petals[4])
  }
}

export function drawHome(paper: Paper, rng: Rng, home: HomeKind, stage: number, hue: number): void {
  const mood = rng.int(0, 3)
  const sight: Sight = { paper, rng, mood, sunX: Math.round(rng.next() < 0.6 ? rng.range(4, 14) : W - rng.range(5, 14)) }
  const ground = GROUNDS[home](sight, stage < STAGE.worldwide)
  if (stage === STAGE.settled) {
    village(sight, ground)
  } else if (stage !== STAGE.rising) {
    city(sight)
  }
  if (stage === STAGE.spacefaring) {
    rocket(sight, home === 'ice')
  } else if (stage === STAGE.inward) {
    gardenDome(sight, hue)
  }
}
