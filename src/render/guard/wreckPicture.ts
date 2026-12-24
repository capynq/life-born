import { hash32 } from '../../sim/rng'
import { edgeInk, fillInk, shadeInk, tintInk, washInk } from '../civInk'
import { Framebuffer } from '../framebuffer'
import { C, PALETTE_RGB } from '../palette'
import type { Family } from '../ships/family'
import { drawShip, type Clip } from '../ships/shipSprite'
import { PURPOSE, TURNS } from '../ships/ships.constants'
import { BURNT_FROM_PX, HALF, HALVES, HOLES, WRECK_SUNS, WRECKS_KEPT } from './guard.constants'

/* The picture of a broken warship (LB-143, step 7): its people's own hull, dead and dark, in two halves or one, cut once and kept. */

const TAU = 2 * Math.PI
const NONE = 255
const OPEN: Clip = () => false

export interface WreckPicture {
  half: number
  /* Each pixel's place in the picture and its ink. */
  x: Int8Array
  y: Int8Array
  ink: Uint8Array
}

const kept = new Map<string, WreckPicture>()
let sheet: Framebuffer | null = null

export function forgetWrecks(): void {
  kept.clear()
}

/* The dead tone of a lit hull's ink: its people's colour stays, muted. */
function deadInk(ink: number, hue: number): number {
  if (ink === edgeInk(hue)) {
    return shadeInk(hue)
  }
  if (ink === fillInk(hue) || ink === washInk(hue)) {
    return tintInk(hue)
  }
  const light = (PALETTE_RGB[ink * 3] * 0.3 + PALETTE_RGB[ink * 3 + 1] * 0.59 + PALETTE_RGB[ink * 3 + 2] * 0.11) / 255
  return light > 0.6 ? C.haze : light > 0.32 ? C.steel : light > 0.12 ? C.slate : C.navy
}

function cut(f: Family, seed: number, len: number, turn: number, sun: number, halves: boolean): WreckPicture {
  const half = Math.ceil(len * 0.8) + 2
  const n = 2 * half + 1
  sheet ??= new Framebuffer(n, n)
  sheet.resize(n, n)
  sheet.clear(NONE)
  const heading = (turn * TAU) / TURNS
  drawShip(sheet, f, PURPOSE.warship, { x: half, y: half, heading, len, burn: 0, light: (sun * TAU) / WRECK_SUNS, over: false }, OPEN)
  const hx = Math.cos(heading)
  const hy = Math.sin(heading)
  const gap = Math.max(1, len * 0.13)
  const bow = (seed & 1) === 0
  const xs: number[] = []
  const ys: number[] = []
  const inks: number[] = []
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const ink = sheet.pixels[j * n + i]
      if (ink === NONE) {
        continue
      }
      const ahead = (i - half) * hx + (j - half) * hy
      const across = Math.round((j - half) * hx - (i - half) * hy)
      const tear = ahead - ((hash32(seed, across + 64) % 3) - 1) * Math.min(1, len * 0.05)
      const front = tear > 0
      if ((!halves && front !== bow) || (len >= BURNT_FROM_PX && hash32(seed, 1000 + Math.round(ahead) * 64 + across) % HOLES === 0)) {
        continue
      }
      const push = halves ? (front ? gap : -gap) : 0
      const slip = halves ? (front ? gap : -gap) * 0.5 : 0
      const x = Math.round(i + hx * push - hy * slip)
      const y = Math.round(j + hy * push + hx * slip)
      if (x >= 0 && y >= 0 && x < n && y < n) {
        xs.push(x)
        ys.push(y)
        inks.push(Math.abs(tear) < 0.7 && len >= BURNT_FROM_PX ? C.maroon : deadInk(ink, f.hue))
      }
    }
  }
  return { half, x: Int8Array.from(xs), y: Int8Array.from(ys), ink: Uint8Array.from(inks) }
}

const stepOf = (angle: number, steps: number): number => ((Math.round((angle / TAU) * steps) % steps) + steps) % steps

/* The hull left of a wreck this far through its life, or null once only specks are. */
export function wreckPicture(f: Family, seed: number, length: number, heading: number, light: number, age: number): WreckPicture | null {
  if (age >= HALF) {
    return null
  }
  const halves = age < HALVES
  const len = Math.round(length)
  const turn = stepOf(heading, TURNS)
  const sun = stepOf(light, WRECK_SUNS)
  const key = `${f.body}.${f.fin}.${f.mark}.${f.engines}.${f.metal}.${f.hue}|${seed}|${len}|${turn}|${sun}|${halves ? 2 : 1}`
  let picture = kept.get(key)
  if (picture === undefined) {
    picture = cut(f, seed, len, turn, sun, halves)
    if (kept.size >= WRECKS_KEPT) {
      kept.delete(kept.keys().next().value as string)
    }
  } else {
    kept.delete(key)
  }
  kept.set(key, picture)
  return picture
}
