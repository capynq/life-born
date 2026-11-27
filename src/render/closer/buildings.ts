import { hash32 } from '../../sim/rng'
import { KIND, type Spec } from './grammar'
import { lightRole, ROLE } from './palette'
import { box, cylinder, dome, dot, gable, MAT, rect, shadow, spire, vline, windows, ziggurat, type Mat, type Pix } from './sprites'
import { FAMILY } from './types'
import { drawDistrict } from './districts'

/* One building from its spec, in its family's materials. Ornament (chimneys, crenels, gardens, antennas, tips) comes from the lot's seed, so neighbours differ and each lot stays the same. */
function bit(seed: number, k: number): number {
  return (hash32(seed, 50 + k) >>> 8) / 16777216
}

/* Frostholm's industrial stone under iron roofs; the early-modern slate roofs over plaster that set E3 apart from E2's tiles. */
const IRON: Mat = { ...MAT.stone, roofL: ROLE.metalL, roof: ROLE.metal, roofD: ROLE.metalD }
const SLATE: Mat = { roofL: ROLE.stoneD, roof: ROLE.rail, roofD: ROLE.rail, wallL: ROLE.wallL, wall: ROLE.wallL, wallD: ROLE.wall }

function midMat(family: number, era: number): Mat {
  if (era <= 3) {
    return family === FAMILY.frostholm ? MAT.stone : MAT.house
  }
  if (era === 4) {
    return family === FAMILY.sandcourt ? MAT.wallRoof : family === FAMILY.frostholm ? IRON : MAT.brick
  }
  return family === FAMILY.sandcourt ? MAT.wallRoof : MAT.concrete
}

function chimney(p: Pix, x: number, top: number): void {
  vline(p, x, top - 3, top, ROLE.brickD)
  dot(p, x, top - 4, ROLE.smokeD)
  dot(p, x + 1, top - 5, ROLE.smoke)
}

/* Smoke from a chimney: puffs that rise and drift with time, each fading to the lighter grey. */
export function plume(p: Pix, x: number, y: number, time: number, seed: number): void {
  for (let k = 0; k < 4; k++) {
    const t = (time * 0.5 + k / 4 + (seed & 255) / 256) % 1
    const py = Math.round(y - t * 9)
    const px = Math.round(x + t * 4 + Math.sin(t * 6 + seed) * 0.8)
    dot(p, px, py, t < 0.5 ? ROLE.smokeD : ROLE.smoke)
    if (t > 0.3) {
      dot(p, px + 1, py, ROLE.smoke)
    }
  }
}

export function drawBuilding(p: Pix, s: Spec, family: number): void {
  const { x, y, w, d, h } = s
  const lit = lightRole(s.era)
  const u = bit(s.seed, 0)
  if (h >= 4) {
    shadow(p, x, y, d, h)
  }
  if (s.kind >= KIND.shed) {
    drawDistrict(p, s, family)
    return
  }
  switch (s.kind) {
    case KIND.hut: {
      rect(p, x, y, w, d, ROLE.timberD)
      rect(p, x, y - 1, w, 1, ROLE.fieldA)
      dot(p, x + 1, y - 2, ROLE.timber)
      dot(p, x + 1, y + d - 1, ROLE.winDark)
      break
    }
    case KIND.tent: {
      rect(p, x, y, w, d, ROLE.wallL)
      dot(p, x + 1, y - 1, ROLE.wall)
      dot(p, x + 1, y + d - 1, ROLE.accentD)
      break
    }
    case KIND.turf: {
      rect(p, x, y - 1, w, d + 1, ROLE.moss)
      rect(p, x, y - 1, w, 1, ROLE.accent)
      dot(p, x + 1, y + d - 1, ROLE.timberD)
      break
    }
    case KIND.stilt: {
      vline(p, x, y + 1, y + d + 1, ROLE.timberD)
      vline(p, x + w - 1, y + 1, y + d + 1, ROLE.timberD)
      rect(p, x, y - 1, w, 2, ROLE.roof)
      rect(p, x, y + 1, w, 1, ROLE.timber)
      dot(p, x + 1, y + 1, ROLE.winDark)
      break
    }
    case KIND.raft: {
      rect(p, x - 1, y + 1, w + 2, d, ROLE.timber)
      rect(p, x - 1, y + d, w + 2, 1, ROLE.timberD)
      gable(p, x + 1, y, w - 2, d - 1, 1, MAT.thatch)
      break
    }
    case KIND.longhouse: {
      const top = gable(p, x, y, w, d, Math.max(1, h - 1), MAT.thatch)
      dot(p, x + 2, top, ROLE.winDark)
      dot(p, x + 2, y + d - 1, lit)
      break
    }
    case KIND.court: {
      box(p, x, y, w, d, h, MAT.wallRoof)
      rect(p, x + 1, y - h + 1, w - 2, d - 2, ROLE.land2)
      dot(p, x + 2, y - h + 1, ROLE.accent)
      dot(p, x + 1, y + d - 1, ROLE.winDark)
      dot(p, x + 3, y + d - 2, lit)
      break
    }
    case KIND.stave: {
      const top = gable(p, x, y, w, d, Math.max(2, h), { ...MAT.house, wall: ROLE.timber, wallD: ROLE.timberD, wallL: ROLE.timber }, 1.8)
      dot(p, x + 1, top + 1, lit)
      dot(p, x, top - 2, ROLE.accent)
      break
    }
    case KIND.house: {
      const m = family === FAMILY.frostholm ? MAT.stone : MAT.house
      const top = gable(p, x, y, w, d, Math.max(2, h), m)
      windows(p, x, top, w, h + 1, 2, 3, lit, s.lit, s.seed)
      break
    }
    case KIND.burgh: {
      const top = gable(p, x, y, w, d, Math.max(3, h), s.era >= 3 ? { ...MAT.stone, roofL: ROLE.accent, roof: ROLE.accent, roofD: ROLE.accentD } : { ...MAT.stone, roofL: ROLE.roofL, roof: ROLE.roof, roofD: ROLE.roofD }, 1.6)
      windows(p, x, top, w, h + 1, 2, 2, lit, s.lit, s.seed)
      if (u < 0.4) {
        chimney(p, x + w - 2, top - 3)
      }
      break
    }
    case KIND.townhouse: {
      const top = gable(p, x, y, w, d, Math.max(3, h), SLATE)
      windows(p, x, top, w, h + 1, 2, 2, lit, s.lit, s.seed)
      if (u < 0.6) {
        chimney(p, x + w - 2, top - 2)
      }
      break
    }
    case KIND.domehouse: {
      const top = box(p, x, y, w, d, h, MAT.wallRoof)
      dome(p, x + Math.floor(w / 2), y - h + 1, Math.max(1, Math.floor(w / 2) - 1), ROLE.wallL, u < 0.4 ? ROLE.accent : ROLE.wallL, ROLE.wall)
      windows(p, x, top, w, h, 2, 2, lit, s.lit, s.seed)
      break
    }
    case KIND.windtower: {
      box(p, x + 1, y, 3, 2, h + 3, MAT.wallRoof)
      dot(p, x + 2, y - h - 2, ROLE.wallD)
      dot(p, x + 2, y - h - 1 + 2, ROLE.winDark)
      box(p, x, y + 2, w, 2, Math.max(1, h - 2), MAT.wallRoof)
      break
    }
    case KIND.tenement: {
      const top = box(p, x, y, w, d, h, midMat(family, s.era))
      windows(p, x, top, w, h, 2, 2, lit, s.lit, s.seed)
      if (u < 0.5) {
        chimney(p, x + 1, y - h)
      }
      break
    }
    case KIND.stack: {
      cylinder(p, x + 1, y + d - 1, 3, h + 4, ROLE.concrete, ROLE.concrete, ROLE.concreteD)
      dot(p, x + 2, y + d - h - 6, ROLE.steam)
      dot(p, x + 1, y + d - h - 7, ROLE.steam)
      dot(p, x + 3, y + d - h - 8, ROLE.steam)
      box(p, x + 3, y + 1, 3, 3, 2, MAT.metal)
      break
    }
    case KIND.warehouse: {
      box(p, x, y, w, d, Math.max(2, h), MAT.metal)
      for (let i = x; i < x + w; i += 2) {
        dot(p, i, y - h, ROLE.metalD)
      }
      dot(p, x + 1, y + d - 1, lit)
      break
    }
    case KIND.midrise: {
      const top = box(p, x, y, w, d, h, midMat(family, s.era))
      windows(p, x, top, w, h, 2, 2, lit, s.lit, s.seed)
      if (u < 0.3) {
        rect(p, x + 1, y - h + 1, 2, 1, ROLE.garden)
      }
      break
    }
    case KIND.tower: {
      const m = family === FAMILY.sandcourt ? MAT.wallRoof : MAT.glass
      const top = box(p, x, y, w, d, h, m)
      windows(p, x, top, w, h, 2, 3, lit, s.lit, s.seed)
      vline(p, x, top, top + h - 1, m.wallL)
      if (u < 0.5) {
        dot(p, x + 1, y - h - 1, ROLE.metal)
        dot(p, x + 1, y - h - 2, ROLE.fireD)
      }
      break
    }
    case KIND.dome: {
      const r = Math.max(2, Math.min(3, Math.floor(w / 2)))
      dome(p, x + 3, y + d - 1, r + (h > 6 ? 1 : 0), ROLE.glassL, ROLE.glass, ROLE.glassD)
      dot(p, x + 3, y + d - 2, lit)
      dot(p, x + 2, y + d - 1, lit)
      break
    }
    case KIND.canopy: {
      for (let i = x; i < x + w; i += 2) {
        vline(p, i, y + d - h, y + d - 1, ROLE.metalD)
      }
      rect(p, x - 1, y + d - h - 2, w + 2, 2, u < 0.5 ? ROLE.wallL : ROLE.glow)
      rect(p, x - 1, y + d - h, w + 2, 1, ROLE.wallD)
      rect(p, x, y + d - 1, w, 1, ROLE.shadow)
      dot(p, x + 2, y + d - 2, lit)
      break
    }
    case KIND.platform: {
      rect(p, x - 1, y + 1, w + 2, d - 1, ROLE.concrete)
      rect(p, x - 1, y + d, w + 2, 1, ROLE.concreteD)
      box(p, x + 1, y + 1, 3, 2, Math.max(3, h), MAT.glass)
      dot(p, x + 2, y - h + 3, lit)
      break
    }
    case KIND.arcology: {
      const m = family === FAMILY.sandcourt ? MAT.wallRoof : family === FAMILY.frostholm ? MAT.ice : MAT.glass
      const top = box(p, x, y, w, d, h, m)
      windows(p, x, top, w, h, 1, 2, lit, s.lit, s.seed)
      for (let j = top + 3; j < top + h; j += 5) {
        rect(p, x, j, w, 1, ROLE.garden)
      }
      rect(p, x, y - h, w, 1, ROLE.garden)
      break
    }
    case KIND.stepped: {
      ziggurat(p, x, y, w, d, h, 3, family === FAMILY.sandcourt ? MAT.wallRoof : MAT.concrete, ROLE.garden)
      windows(p, x, y + d - Math.floor(h / 3), w, Math.floor(h / 3), 1, 2, lit, s.lit, s.seed)
      break
    }
    case KIND.spire: {
      const m = family === FAMILY.sandcourt ? [ROLE.glow, ROLE.wallD] : family === FAMILY.frostholm ? [ROLE.metalL, ROLE.metalD] : [ROLE.glassL, ROLE.glassD]
      box(p, x, y + 1, w, d - 1, Math.min(4, Math.floor(h / 6)), MAT.metal)
      spire(p, x + Math.floor(w / 2), y + d - 1, h, Math.max(3, w), m[0], m[1], ROLE.glow)
      for (let j = y + d - 4; j > y + d - h + 2; j -= 3) {
        if (hash32(s.seed, j) / 4294967296 < s.lit) {
          dot(p, x + Math.floor(w / 2), j, lit)
        }
      }
      break
    }
    case KIND.row: {
      const m = family === FAMILY.tidewright ? MAT.house : family === FAMILY.frostholm ? IRON : MAT.brick
      const top = gable(p, x, y, w, d, Math.max(2, h), { ...m, roofL: ROLE.roofL, roof: ROLE.roof, roofD: ROLE.roofD })
      windows(p, x, top, w, h + 1, 2, 2, lit, s.lit, s.seed)
      if (u < 0.5) {
        chimney(p, x + 1, top - 2)
      }
      break
    }
    case KIND.factory: {
      const top = box(p, x, y, w, d, Math.max(3, h), MAT.brick)
      for (let i = x; i < x + w; i += 2) {
        dot(p, i, y - Math.max(3, h) - 1, ROLE.brickD)
        dot(p, i + 1, y - Math.max(3, h), ROLE.glassD)
      }
      windows(p, x, top, w, Math.max(3, h), 2, 2, lit, s.lit, s.seed)
      const cx = x + w - 2
      const ct = y - Math.max(3, h) - 7
      vline(p, cx, ct, y - 2, ROLE.brickD)
      plume(p, cx, ct - 1, s.time, s.seed)
      break
    }
    case KIND.lowrise: {
      const top = box(p, x, y, w, d, Math.max(2, h), s.era >= 6 ? MAT.wallRoof : MAT.concrete)
      rect(p, x + 1, y - Math.max(2, h) + 1, w - 2, d - 2, ROLE.garden)
      windows(p, x, top, w, Math.max(2, h), 2, 2, lit, s.lit, s.seed)
      break
    }
    case KIND.park: {
      rect(p, x, y, w, d, ROLE.garden)
      for (let k = 0; k < 3; k++) {
        const px = x + 1 + ((s.seed >>> (k * 3)) % 4)
        const py = y + ((s.seed >>> (k * 5 + 1)) % 3)
        dot(p, px, py, ROLE.tree)
        dot(p, px, py - 1, ROLE.garden)
      }
      dot(p, x + 2, y + 2, ROLE.roadLine)
      dot(p, x + 3, y + 2, ROLE.roadLine)
      break
    }
    case KIND.sprawl: {
      box(p, x, y, w, d, Math.max(2, h), MAT.metal)
      rect(p, x, y - Math.max(2, h), w, d, ROLE.glowD)
      rect(p, x + 1, y - Math.max(2, h) + 1, w - 2, 1, ROLE.glow)
      dot(p, x + 1, y + d - 1, lit)
      dot(p, x + 4, y + d - 1, lit)
      break
    }
    case KIND.mirror: {
      for (let j = 0; j < d; j++) {
        for (let i = 0; i < w; i++) {
          dot(p, x + i, y + j, (i + j) % 2 === 0 ? ROLE.glassL : ROLE.glow)
        }
      }
      break
    }
    case KIND.plaza: {
      rect(p, x, y, w, d, ROLE.roadLine)
      dot(p, x + 2, y + 1, ROLE.garden)
      dot(p, x + 4, y + 2, ROLE.garden)
      break
    }
    default:
      break
  }
}
