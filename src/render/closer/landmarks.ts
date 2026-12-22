import { hash32 } from '../../sim/rng'
import { bayer } from '../dither'
import { ERA, PURPOSE } from '../../systems/world/config'
import { lightRole, ROLE } from './palette'
import { box, cylinder, dome, dot, gable, line, MAT, rect, spire, vline, windows, ziggurat, type Pix } from './sprites'
import { FAMILY } from './types'

/* Purpose landmarks (design 5.4): one per town, at the centre for a capital, a shrine, a fortress, a science town or a farm town, and at the head of its district for a port, a mine, an industry town or a spaceport. Each scales with the era, and a shrine keeps the temple of its founding through every rebuild. */
export interface Mark {
  purpose: number
  era: number
  family: number
  gravity: number
  x: number
  y: number
  seed: number
  time: number
  /* Night lights and motion off (a ruin, a plague town, a town whose people left). */
  still: boolean
}

function palace(p: Pix, m: Mark): void {
  const { x, y, era, gravity } = m
  const lit = lightRole(era)
  const g = gravity
  if (era <= ERA.villages) {
    gable(p, x - 1, y, 8, 4, 3, MAT.house, 1.4)
    dot(p, x + 3, y - 5, ROLE.accent)
    return
  }
  if (era <= ERA.earlyModern) {
    const top = box(p, x - 2, y, 10, 4, Math.round(5 * g), MAT.stone)
    windows(p, x - 2, top, 10, Math.round(5 * g), 2, 2, lit, 0.4, m.seed)
    box(p, x - 3, y - 1, 3, 3, Math.round(8 * g), MAT.stone)
    box(p, x + 7, y - 1, 3, 3, Math.round(8 * g), MAT.stone)
    dome(p, x + 3, y - Math.round(5 * g) + 1, 2, ROLE.roofL, ROLE.roof, ROLE.roofD)
    dot(p, x + 3, y - Math.round(5 * g) - 3, ROLE.accent)
    return
  }
  if (era === ERA.industrial) {
    const top = box(p, x - 3, y, 12, 4, Math.round(8 * g), MAT.stone)
    windows(p, x - 3, top, 12, Math.round(8 * g), 2, 2, lit, 0.5, m.seed)
    dome(p, x + 3, y - Math.round(8 * g) + 1, 3, ROLE.metalL, ROLE.metal, ROLE.metalD)
    vline(p, x + 3, y - Math.round(8 * g) - 6, y - Math.round(8 * g) - 3, ROLE.metalD)
    dot(p, x + 3, y - Math.round(8 * g) - 7, ROLE.accent)
    return
  }
  const h = Math.round((era === ERA.space ? 22 : era === ERA.interstellar ? 34 : 44) * g)
  if (gravity < 0.8) {
    ziggurat(p, x - 4, y + 1, 14, 5, h, 5, MAT.concrete, ROLE.garden)
  } else {
    box(p, x - 3, y + 1, 12, 4, Math.round(h * 0.35), MAT.glass)
    spire(p, x + 3, y + 4 - Math.round(h * 0.35), Math.round(h * 0.65), 7, ROLE.glassL, ROLE.glassD, ROLE.glow)
  }
  dot(p, x + 3, y + 1 - h - 1, m.still ? ROLE.metal : ROLE.beacon)
}

function temple(p: Pix, m: Mark): void {
  const { x, y, family } = m
  const era = Math.min(m.era, ERA.earlyModern)
  const lit = lightRole(m.era)
  if (era <= ERA.villages) {
    rect(p, x, y + 1, 6, 3, ROLE.stone)
    for (let i = 0; i < 6; i += 2) {
      vline(p, x + i, y - 2, y + 1, ROLE.stoneD)
    }
    dot(p, x + 3, y + 2, ROLE.fire)
    return
  }
  if (family === FAMILY.sandcourt || family === FAMILY.tidewright) {
    ziggurat(p, x - 3, y + 2, 12, 5, 12, 4, MAT.wallRoof, -1)
    dot(p, x + 3, y - 11, ROLE.accent)
    return
  }
  const t = box(p, x - 1, y, 8, 4, 6, MAT.stone)
  windows(p, x - 1, t, 8, 6, 3, 2, lit, 0.5, m.seed)
  gable(p, x - 1, y - 6, 8, 3, 0, MAT.house, 1.2)
  box(p, x + 5, y + 1, 3, 3, era >= ERA.earlyModern ? 15 : 11, MAT.stone)
  spire(p, x + 6, y + 4 - (era >= ERA.earlyModern ? 15 : 11), 5, 3, ROLE.roofL, ROLE.roofD, ROLE.accent)
}

function keep(p: Pix, m: Mark): void {
  const { x, y, era } = m
  if (era <= ERA.earlyModern) {
    const h = Math.round(9 * m.gravity)
    box(p, x, y, 6, 4, h, MAT.stone)
    for (let i = 0; i < 6; i += 2) {
      dot(p, x + i, y - h - 1, ROLE.stone)
    }
    dot(p, x + 2, y - h + 4, ROLE.winDark)
    vline(p, x + 3, y - h - 5, y - h - 1, ROLE.timberD)
    rect(p, x + 4, y - h - 5, 2, 1, ROLE.accent)
    return
  }
  if (era === ERA.industrial) {
    box(p, x - 2, y + 1, 10, 3, 2, MAT.concrete)
    for (let i = 0; i < 10; i += 3) {
      dot(p, x - 2 + i, y + 2, ROLE.winDark)
    }
    return
  }
  dome(p, x + 3, y + 3, 7, ROLE.glow, ROLE.glowD, ROLE.glowD)
  box(p, x + 1, y + 1, 4, 3, 3, MAT.metal)
}

function observatory(p: Pix, m: Mark): void {
  const { x, y, era } = m
  box(p, x, y + 1, 6, 3, era >= ERA.space ? 5 : 3, MAT.concrete)
  dome(p, x + 3, y + 1 - (era >= ERA.space ? 5 : 3), 2, ROLE.metalL, ROLE.metal, ROLE.metalD)
  dot(p, x + 3, y - (era >= ERA.space ? 7 : 5), ROLE.winDark)
  for (const [dx, dy] of [
    [-6, 3],
    [10, 2],
  ]) {
    line(p, x + dx, y + dy, x + dx + 2, y + dy - 3, ROLE.metal)
    line(p, x + dx + 1, y + dy - 3, x + dx + 4, y + dy - 1, ROLE.metalL)
    vline(p, x + dx + 2, y + dy - 1, y + dy + 1, ROLE.metalD)
  }
}

function granary(p: Pix, m: Mark): void {
  const { x, y, era } = m
  if (era >= ERA.space) {
    const top = box(p, x, y, 6, 4, Math.round(14 * m.gravity), MAT.glass)
    for (let j = top + 1; j < y + 4; j += 2) {
      rect(p, x + 1, j, 4, 1, ROLE.garden)
    }
    return
  }
  cylinder(p, x + 1, y + 3, 3, era >= ERA.industrial ? 9 : 5, ROLE.wallL, ROLE.wall, ROLE.wallD)
  dome(p, x + 2, y + 3 - (era >= ERA.industrial ? 9 : 5), 1, ROLE.roofL, ROLE.roof, ROLE.roofD)
  if (era >= ERA.industrial) {
    cylinder(p, x + 4, y + 3, 2, 8, ROLE.metalL, ROLE.metal, ROLE.metalD)
  }
}

function headframe(p: Pix, m: Mark): void {
  const { x, y, era } = m
  if (era >= ERA.space) {
    line(p, x - 6, y + 3, x + 14, y - 12, ROLE.metal)
    line(p, x - 6, y + 4, x + 14, y - 11, ROLE.metalD)
    rect(p, x + 13, y - 13, 3, 2, ROLE.glow)
    return
  }
  line(p, x, y + 3, x + 3, y - 6, ROLE.timberD)
  line(p, x + 6, y + 3, x + 3, y - 6, ROLE.timberD)
  rect(p, x + 2, y - 7, 3, 1, ROLE.metal)
  dot(p, x + 3, y - 8, ROLE.metalD)
  rect(p, x + 7, y + 1, 4, 3, ROLE.hillDark)
  dot(p, x + 8, y, ROLE.rubbleD)
}

function lighthouse(p: Pix, m: Mark): void {
  const { x, y, era } = m
  if (era >= ERA.industrial) {
    for (let k = 0; k < 2; k++) {
      const cx = x + k * 6
      vline(p, cx, y - 10, y + 3, ROLE.accent)
      line(p, cx, y - 10, cx + 5, y - 10, ROLE.accent)
      vline(p, cx + 5, y - 10, y - 7, ROLE.metalD)
    }
    return
  }
  cylinder(p, x + 2, y + 3, 2, 9, ROLE.wallL, ROLE.wallL, ROLE.wall)
  rect(p, x + 2, y - 3, 2, 1, ROLE.accent)
  dot(p, x + 2, y - 7, m.still ? ROLE.wallD : ROLE.fire)
}

function foundry(p: Pix, m: Mark): void {
  const { x, y, era } = m
  if (era >= ERA.interstellar) {
    box(p, x - 2, y + 1, 10, 3, 5, MAT.metal)
    vline(p, x + 3, p.y0, y - 5, ROLE.tether)
    return
  }
  if (era >= ERA.space) {
    box(p, x - 3, y + 1, 12, 3, 4, MAT.concrete)
    rect(p, x - 3, y - 3, 12, 1, ROLE.glassL)
    return
  }
  box(p, x - 2, y + 1, 10, 3, 4, MAT.brick)
  for (let i = 0; i < 10; i += 3) {
    dot(p, x - 2 + i, y - 4, ROLE.brickD)
  }
  for (const cx of [x, x + 4]) {
    vline(p, cx, y - 10, y - 3, ROLE.brickD)
  }
}

function launchPad(p: Pix, m: Mark): void {
  const { x, y, era, time } = m
  const n = era >= ERA.interstellar ? 3 : 1
  for (let k = 0; k < n; k++) {
    const px = x + k * 12 - (n - 1) * 6
    for (let j = -2; j <= 2; j++) {
      for (let i = -4; i <= 4; i++) {
        if ((i * i) / 16 + (j * j) / 4 <= 1) {
          dot(p, px + i, y + 2 + j, i * i + j * j <= 1 ? ROLE.padMark : ROLE.pad)
        }
      }
    }
    vline(p, px + 3, y - 8, y + 2, ROLE.metalD)
    dot(p, px + 2, y - 6, ROLE.metal)
    const t = (time * 0.18 + k * 0.37) % 1
    const rise = m.still || t < 0.6 ? 0 : Math.round((t - 0.6) * 160)
    if (m.still) {
      continue
    }
    vline(p, px, y - 6 - rise, y + 1 - rise, ROLE.wallL)
    dot(p, px, y - 7 - rise, ROLE.accent)
    if (rise > 0) {
      dot(p, px, y + 2 - rise, ROLE.flame)
      dot(p, px, y + 3 - rise, ROLE.fire)
    }
  }
}

export function drawLandmark(p: Pix, m: Mark): void {
  switch (m.purpose) {
    case PURPOSE.capital:
      palace(p, m)
      break
    case PURPOSE.holy:
      temple(p, m)
      break
    case PURPOSE.fortress:
      keep(p, m)
      break
    case PURPOSE.science:
      observatory(p, m)
      break
    case PURPOSE.farming:
      granary(p, m)
      break
    case PURPOSE.mining:
      headframe(p, m)
      break
    case PURPOSE.port:
      lighthouse(p, m)
      break
    case PURPOSE.industry:
      foundry(p, m)
      break
    case PURPOSE.spaceport:
      launchPad(p, m)
      break
  }
}

/* A dithered ring of rubble-coloured stone: town walls (E2, E3), a star fort's bastions for a fortress. */
/* Town walls: a stone ring with towers (a star fort for an early-modern fortress), or a village chief's timber palisade. */
export function drawWalls(p: Pix, cx: number, cy: number, r: number, star: boolean, ok: (x: number, y: number) => boolean, timber = false): void {
  const [face, top] = timber ? [ROLE.timber, ROLE.timberD] : [ROLE.stone, ROLE.stoneD]
  const n = Math.ceil(r * 7)
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2
    const rr = star ? r * (0.86 + 0.22 * Math.abs(Math.cos(a * 2.5))) : r
    const x = Math.round(cx + Math.cos(a) * rr)
    const y = Math.round(cy + (Math.sin(a) * rr) / 1.3)
    if (!ok(x, y)) {
      continue
    }
    dot(p, x, y, face)
    dot(p, x, y - 1, top)
    if (timber && k % 2 === 0) {
      dot(p, x, y - 2, top)
    } else if (!timber && k % Math.max(6, Math.round(n / 14)) === 0) {
      rect(p, x - 1, y - 2, 3, 2, face)
      dot(p, x, y - 3, top)
    }
  }
}

/* Strip fields round a farming town (rotated by the town's seed); later, larger fields; a famine or a dead town leaves them dry. */
export function fieldRole(x: number, y: number, seed: number, era: number, dry: boolean): number {
  const a = ((seed & 1023) / 1023) * Math.PI
  const s = x * Math.cos(a) + y * Math.sin(a) * 1.3
  const t = -x * Math.sin(a) + y * Math.cos(a) * 1.3
  const width = era <= ERA.villages ? 3 : era <= ERA.earlyModern ? 4 : 8
  const strip = Math.floor(s / width)
  const block = Math.floor(t / (era <= ERA.earlyModern ? 9 : 16))
  const pick = hash32(hash32(seed, strip), block) % 5
  if (dry) {
    return pick < 2 ? ROLE.fieldDry : bayer(x, y) < 0.4 ? ROLE.dust : ROLE.fieldDry
  }
  return pick < 2 ? ROLE.fieldA : pick < 4 ? ROLE.fieldB : ROLE.land1
}
