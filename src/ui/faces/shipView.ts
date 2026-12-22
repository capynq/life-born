import type { Rng } from '../../sim/rng'
import { C } from '../../render/palette'
import { clothOf } from './clothes'
import { FACE_H as H, FACE_W as W } from './faces.constants'
import type { FaceLook } from './kit'
import type { Paper } from './paper'
import { FAR_SUNS, HOME_RADIUS, HOME_TONES, NEBULA_SIGHT, WINDOW_STARS } from './views.constants'

/* The window of a ship behind a people that lives among the stars (LB-134): its home world outside, or a far sun for a people that broke away and has no home world, and a wall whose lamp is lit in the people's map hue. */

const WALL = { edge: 3, sill: 12, corner: 5, clear: 30, rim: 44, seam: 8 } as const
const PORTHOLE = { middle: 27, wide: 25.5, high: 25.5, power: 2.4, rim: 1.16, seamFrom: 1.3, seamTo: 1.42 } as const

function nebula(paper: Paper): void {
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const thick = Math.sin(x * 0.12 + y * 0.07) + Math.sin(y * 0.16 - x * 0.05 + 2) + 0.35 * Math.sin(x * 0.4 + y * 0.3)
      if (thick > 1.35 || (thick > 0.9 && (x + y) % 2 === 0)) {
        paper.put(x, y, thick > 1.5 ? C.violet : C.plum)
      }
    }
  }
}

function farSun(paper: Paper, rng: Rng, cx: number, cy: number): void {
  const sun = FAR_SUNS[rng.int(0, FAR_SUNS.length)]
  const radius = rng.int(4, 8)
  for (let y = -radius - 3; y <= radius + 3; y++) {
    for (let x = -radius - 3; x <= radius + 3; x++) {
      const out = Math.hypot(x, y) - radius
      if (out < 0) {
        paper.put(cx + x, cy + y, out < -1.4 ? sun.core : sun.rim)
      } else if (out < 2.6 && (x + y) % 2 === 0) {
        paper.put(cx + x, cy + y, sun.halo)
      }
    }
  }
}

function homeWorld(paper: Paper, rng: Rng, look: FaceLook, radius: number, cx: number, cy: number): void {
  const tones = HOME_TONES[look.home]
  const phase = rng.range(0, 6)
  for (let y = -radius; y <= radius; y++) {
    for (let x = -radius; x <= radius; x++) {
      if (x * x + y * y > radius * radius + 4) {
        continue
      }
      const z = Math.sqrt(Math.max(0, radius * radius - x * x - y * y))
      const light = (0.572 * z - 0.58 * (x + y)) / radius
      const isLand = Math.sin(x * 0.55 + phase) + Math.sin(y * 0.8 + x * 0.25 + phase * 2) > 0.5
      paper.put(cx + x, cy + y, light < 0.05 ? C.abyss : light < 0.35 ? tones.dark : isLand ? tones.land : light > 0.8 ? tones.glint : tones.ground)
    }
  }
}

function porthole(paper: Paper): void {
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const u = (x + 0.5 - W / 2) / PORTHOLE.wide
      const v = (y - PORTHOLE.middle) / PORTHOLE.high
      const out = Math.abs(u) ** PORTHOLE.power + Math.abs(v) ** PORTHOLE.power
      if (out > 1) {
        paper.put(x, y, out < PORTHOLE.rim ? (u + v < 0 ? C.steel : C.slate) : out > PORTHOLE.seamFrom && out < PORTHOLE.seamTo ? C.deep : C.navy)
      }
    }
  }
}

function squareWindow(paper: Paper): void {
  const inner = WALL.edge + WALL.corner
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const dx = Math.max(0, inner - x, x - (W - 1 - inner))
      const dy = Math.max(0, inner - y, y - (H - 1 - WALL.sill))
      const corner = dx * dx + dy * dy
      if (corner <= WALL.clear && x >= WALL.edge && x < W - WALL.edge && y >= WALL.edge) {
        continue
      }
      const onRim = corner < WALL.rim && x >= 1 && x < W - 1 && y >= 1
      paper.put(x, y, onRim ? (x < W / 2 || y < WALL.edge + 1 ? C.steel : C.slate) : y % WALL.seam === WALL.seam - 1 ? C.deep : C.navy)
    }
  }
}

export function drawShip(paper: Paper, rng: Rng, look: FaceLook): void {
  paper.ink.fill(C.void)
  for (let k = 0; k < 45; k++) {
    paper.put(rng.int(0, W), rng.int(0, H), WINDOW_STARS[rng.int(0, WINDOW_STARS.length)])
  }
  const sight = rng.int(0, HOME_RADIUS.length)
  const round = rng.next() < 1 / 3
  if (sight === NEBULA_SIGHT) {
    nebula(paper)
  }
  const cx = rng.next() < 0.5 ? 9 : W - 10
  const cy = rng.int(17, 23)
  if (look.brokeAway) {
    farSun(paper, rng, cx, cy)
  } else {
    homeWorld(paper, rng, look, HOME_RADIUS[sight], cx, cy)
  }
  if (round) {
    porthole(paper)
  } else {
    squareWindow(paper)
  }
  paper.block(W / 2 - 5, 0, W / 2 + 4, 0, clothOf(look.hue)[3])
}
