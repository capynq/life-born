import { edgeInk, fillInk } from '../civInk'
import { C } from '../palette'
import { DETAIL_FROM_PX, DOME, GLOW, PIXEL_BELOW, ROOFS, SHADOWS, SHELLS, SPLIT_FROM_PX } from './colonies.constants'
import type { ColonyPen } from './colonyPen'
import type { Part } from './colonyPlans'

/* What stands up from the ground (LB-143): domes and blocks, drawn upright at the pixel their foot is on, with their shadow away from the star. */
export interface Build {
  hue: number
  plan: number
  ruined: boolean
  /* Whether this one's lights are on. */
  on: boolean
}

function shade(p: ColonyPen, x: number, y: number, wide: number, long: number, ink: number): void {
  const n = Math.ceil(long + wide)
  for (let j = -n; j <= n; j++) {
    for (let i = -n; i <= n; i++) {
      const along = -(i * p.toX + j * p.toY)
      if (along < 0) {
        continue
      }
      const across = Math.abs(i * p.toY - j * p.toX)
      const past = along - long
      if (across <= wide && (past <= 0 || past * past + across * across <= wide * wide)) {
        p.put(x + i, y + j, ink)
      }
    }
  }
}

/* From afar a building is a single pixel: its people's colour or its shell by day, a light by night. */
function pixel(p: ColonyPen, part: Part, b: Build, hour: number): void {
  if (hour < 2) {
    p.put(p.x, p.y, b.ruined ? SHELLS.ruin[hour + 1] : part.core ? (hour === 0 ? edgeInk(b.hue) : fillInk(b.hue)) : SHELLS.white[hour])
  } else if (b.on) {
    p.put(p.x, p.y, part.core ? C.starPale : C.starYellow, part.core ? GLOW.core : GLOW.warm)
  }
}

export function dome(p: ColonyPen, part: Part, b: Build, shell: readonly number[], inside: number): void {
  const q = part.w * p.R
  const { x, y } = p
  const hour = p.hour(part.own)
  if (q < PIXEL_BELOW) {
    pixel(p, part, b, hour)
    return
  }
  const n = Math.ceil(q - 0.2)
  if (hour < 2 && q >= 1.5) {
    shade(p, x, y, q * 0.7, q * (hour === 1 ? 1.1 : 0.4 + 0.4 * p.low), SHADOWS[b.plan])
  }
  const skin = b.ruined ? SHELLS.ruin : part.core ? [edgeInk(b.hue), hour === 0 ? shell[0] : fillInk(b.hue), shell[2]] : shell
  const whole = (q + 0.25) * (q + 0.25)
  for (let j = -n; j <= n; j++) {
    for (let i = -n; i <= n; i++) {
      const off = (i * i + j * j) / whole
      if (off > 1) {
        continue
      }
      const d = Math.sqrt(off)
      /* A broken shell keeps its rim and a rib or two. */
      if (b.ruined && d < DOME.broken && (i * 3 + j * 5 + Math.floor(part.own * 7)) % 4 !== 0) {
        p.put(x + i, y + j, hour < 2 ? C.darkRock : C.deep)
      } else if (hour < 2) {
        const t = (i * p.toX + j * p.toY) / q
        const step = t > DOME.sunny ? 0 : t > DOME.half ? 1 : 2
        p.put(x + i, y + j, !b.ruined && d < DOME.window && q >= DETAIL_FROM_PX ? (t > DOME.shine ? C.white : b.on ? inside : C.steel) : skin[Math.min(2, step + hour)])
      } else if (b.on) {
        p.put(x + i, y + j, d < DOME.bright ? C.starPale : d < DOME.warm ? C.starYellow : part.core ? edgeInk(b.hue) : C.ochre, d < DOME.bright ? GLOW.core : d < DOME.warm ? GLOW.warm : 0)
      } else {
        p.put(x + i, y + j, i * p.toX + j * p.toY > q * 0.4 ? C.slate : C.navy)
      }
    }
  }
}

/* A house or a tower: its roof, and below it the wall it shows the eye. */
export function block(p: ColonyPen, part: Part, b: Build): void {
  const q = part.w * p.R
  const hour = p.hour(part.own)
  if (q < PIXEL_BELOW * 0.62) {
    pixel(p, part, b, hour)
    return
  }
  const wide = Math.max(1, Math.round(2 * q))
  const deep = Math.max(1, Math.round(1.7 * q * p.z))
  const tall = Math.max(1, Math.round(part.h * p.R * (b.ruined ? 0.3 : 0.6)))
  if (hour < 2 && q >= 1) {
    shade(p, p.x, p.y, q * 0.7, q * 0.4 + tall * (hour === 1 ? 0.8 : 0.5 * p.low), SHADOWS[b.plan])
  }
  const left = p.x - (wide >> 1)
  const foot = p.y + (deep >> 1)
  if (part.core || wide < SPLIT_FROM_PX) {
    house(p, part, b, hour, left, foot, wide, deep, tall, part.own)
    return
  }
  /* Up close a block is seen to be four houses. */
  const w = (wide - 1) >> 1
  const d = Math.max(2, deep >> 1)
  for (let k = 0; k < 4; k++) {
    const own = (part.own + 0.37 * (k + 1)) % 1
    house(p, part, b, hour, left + (k % 2) * (wide - w), foot - (k < 2 ? deep - d : 0), w, d, Math.max(1, Math.round(tall * (0.45 + 0.6 * own))), own)
  }
}

function house(p: ColonyPen, part: Part, b: Build, hour: number, left: number, foot: number, wide: number, deep: number, tall: number, own: number): void {
  const top = foot - tall - deep + 1
  const roof = b.ruined ? C.haze : part.core ? (hour === 0 ? edgeInk(b.hue) : fillInk(b.hue)) : ROOFS[Math.floor(own * 4.99)]
  for (let j = 0; j < deep + tall; j++) {
    const wall = j >= deep
    for (let i = 0; i < wide; i++) {
      const window = wall && (tall === 1 || (j - deep) % 2 === 0) && (i + Math.floor(own * 9)) % 2 === 0
      if (b.ruined && (i * 5 + j * 3 + Math.floor(own * 13)) % 4 === 0) {
        continue
      }
      if (hour < 2) {
        p.put(left + i, top + j, !wall ? (hour === 1 && !part.core ? C.haze : roof) : b.ruined ? C.slate : window && wide >= DETAIL_FROM_PX * 2 ? C.slate : hour === 0 ? C.haze : C.steel)
      } else if (b.on && (window || (part.core && !wall && (i + j) % 2 === 0))) {
        p.put(left + i, top + j, part.core && !wall ? edgeInk(b.hue) : (i + j + Math.floor(own * 5)) % 3 === 0 ? C.starPale : C.starYellow, part.core ? GLOW.core : GLOW.warm)
      } else {
        p.put(left + i, top + j, wall ? C.navy : C.slate)
      }
    }
  }
}

/* The mark of the people over their middle hall: a small pennant in their colour, on a mast from its far edge. */
export function beacon(p: ColonyPen, a: number, b: number, r: number, hue: number, on: boolean): void {
  const tall = Math.max(2, Math.round(r * p.R * 0.7))
  p.spot(a, b + r)
  const hour = p.hour(0.5)
  const { x, y } = p
  for (let k = 0; k <= tall; k++) {
    p.put(x, y - k, hour < 2 ? C.slate : C.steel)
  }
  const wide = Math.max(1, Math.round(tall * 0.8))
  const ink = hour === 2 && !on ? C.slate : hour === 1 ? fillInk(hue) : edgeInk(hue)
  for (let j = 0; j < Math.max(1, wide >> 1); j++) {
    for (let i = 1; i <= wide; i++) {
      p.put(x + i, y - tall + j, ink, hour === 2 && on ? GLOW.warm : 0)
    }
  }
}
