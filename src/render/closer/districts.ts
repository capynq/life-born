import { hash32 } from '../../sim/rng'
import { ERA } from '../../systems/world/config'
import type { Spec } from './grammar'
import { KIND } from './kinds'
import { lightRole, ROLE } from './palette'
import { box, cylinder, dome, dot, gable, line, MAT, rect, vline, windows, type Pix } from './sprites'
import { FAMILY } from './types'

/* The purpose districts' buildings (design 5.4): what a town is for, built lot by lot in its district. */
function smoke(p: Pix, x: number, y: number, time: number, seed: number): void {
  for (let k = 0; k < 3; k++) {
    const t = (time * 0.45 + k / 3 + (seed & 255) / 256) % 1
    dot(p, Math.round(x + t * 3), Math.round(y - t * 8), t < 0.5 ? ROLE.smokeD : ROLE.smoke)
  }
}

export function drawDistrict(p: Pix, s: Spec, family: number): void {
  const { x, y, w, d, era } = s
  const h = Math.max(2, s.h)
  const lit = lightRole(era)
  const u = (hash32(s.seed, 91) >>> 8) / 16777216
  switch (s.kind) {
    case KIND.shed: {
      const m = era >= ERA.kingdoms ? MAT.stone : MAT.timber
      const top = gable(p, x, y + 1, 6, 3, 2, { ...m, roofL: ROLE.timber, roof: ROLE.timberD, roofD: ROLE.rail })
      dot(p, x + 2, top + 1, ROLE.winDark)
      dot(p, x + 3, top + 1, ROLE.winDark)
      break
    }
    case KIND.silo: {
      const metal = era >= ERA.industrial
      cylinder(p, x + 1, y + 3, 3, metal ? 8 : 5, metal ? ROLE.metalL : ROLE.wallL, metal ? ROLE.metal : ROLE.wall, metal ? ROLE.metalD : ROLE.wallD)
      dome(p, x + 2, y + 3 - (metal ? 8 : 5), 1, ROLE.roofL, ROLE.roof, ROLE.roofD)
      if (metal || u < 0.5) {
        cylinder(p, x + 4, y + 3, 2, metal ? 6 : 4, ROLE.wallL, ROLE.wall, ROLE.wallD)
      }
      break
    }
    case KIND.greenhouse: {
      if (h >= 8) {
        const top = box(p, x + 1, y, 4, 3, h, MAT.glass)
        for (let j = top + 1; j < y + 3; j += 2) {
          rect(p, x + 1, j, 4, 1, ROLE.garden)
        }
        break
      }
      for (let j = 0; j < 3; j++) {
        rect(p, x, y + j + 1, 6, 1, j % 2 === 0 ? ROLE.glassL : ROLE.garden)
      }
      break
    }
    case KIND.container: {
      const tones = [ROLE.roof, ROLE.accent, ROLE.glass, ROLE.metalL]
      for (let j = 0; j < 3; j++) {
        for (let i = 0; i < 3; i++) {
          rect(p, x + i * 2, y + j + 1 - (hash32(s.seed, j * 3 + i) % 2), 2, 1, tones[hash32(s.seed, 9 + j * 3 + i) % 4])
        }
      }
      vline(p, x + 5, y - 6, y + 3, ROLE.accent)
      line(p, x + 5, y - 6, x + 1, y - 6, ROLE.accent)
      break
    }
    case KIND.shrine: {
      const step = era >= ERA.space ? ROLE.glow : ROLE.accent
      rect(p, x + 1, y + 2, 5, 2, ROLE.stone)
      if (family === FAMILY.sandcourt || family === FAMILY.tidewright) {
        rect(p, x + 2, y, 3, 2, ROLE.wallL)
        dot(p, x + 3, y - 1, step)
      } else {
        dome(p, x + 3, y + 1, 2, ROLE.wallL, step, ROLE.accentD)
        vline(p, x + 3, y - 3, y - 2, ROLE.accentD)
      }
      dot(p, x + 1, y + 1, ROLE.tree)
      dot(p, x + 5, y + 1, ROLE.tree)
      dot(p, x + 3, y + 3, era >= ERA.industrial ? lit : ROLE.fire)
      break
    }
    case KIND.barracks: {
      const top = box(p, x, y + 1, 6, 3, 2, MAT.stone)
      for (let i = 0; i < 6; i += 2) {
        dot(p, x + i, y - 2, ROLE.stone)
      }
      dot(p, x + 2, top + 1, ROLE.winDark)
      dot(p, x + 4, top + 1, ROLE.winDark)
      vline(p, x + 5, y - 5, y - 2, ROLE.timberD)
      dot(p, x + 4, y - 5, ROLE.accent)
      break
    }
    case KIND.bunker: {
      if (era >= ERA.space) {
        dome(p, x + 3, y + 3, 3, ROLE.glowD, ROLE.metal, ROLE.metalD)
        dot(p, x + 3, y + 1, lit)
        break
      }
      rect(p, x, y + 2, 6, 2, ROLE.concreteD)
      rect(p, x + 1, y + 1, 4, 1, ROLE.concrete)
      dot(p, x + 2, y + 2, ROLE.winDark)
      line(p, x - 1, y + 4, x + 6, y + 4, ROLE.mud, 2)
      break
    }
    case KIND.workshop: {
      if (era >= ERA.industrial) {
        line(p, x + 1, y + 3, x + 3, y - 6, ROLE.metalD)
        line(p, x + 5, y + 3, x + 3, y - 6, ROLE.metalD)
        rect(p, x + 2, y - 7, 3, 1, ROLE.metal)
        dot(p, x + 3, y - 8, ROLE.accent)
        rect(p, x, y + 2, 6, 2, ROLE.rubbleD)
        break
      }
      const top = box(p, x, y + 1, 5, 3, 2, MAT.stone)
      dot(p, x + 1, top + 1, ROLE.fire)
      vline(p, x + 4, y - 4, y - 1, ROLE.stoneD)
      smoke(p, x + 4, y - 5, s.time, s.seed)
      break
    }
    case KIND.fab: {
      box(p, x, y + 1, 6, 3, Math.max(3, Math.min(6, h)), MAT.wallRoof)
      rect(p, x, y + 1 - Math.max(3, Math.min(6, h)), 6, 1, ROLE.glassL)
      dot(p, x + 1, y + 3, lit)
      dot(p, x + 4, y + 3, lit)
      if (era >= ERA.interstellar && u < 0.2) {
        vline(p, x + 3, p.y0, y - 6, ROLE.tether)
      }
      break
    }
    case KIND.labdome: {
      dome(p, x + 2, y + 3, 2, ROLE.wallL, ROLE.wall, ROLE.wallD)
      dot(p, x + 2, y, ROLE.winDark)
      if (era >= ERA.industrial) {
        line(p, x + 4, y + 2, x + 5, y - 1, ROLE.metal)
        line(p, x + 5, y - 1, x + 6, y + 1, ROLE.metalL)
        dot(p, x + 5, y + 3, ROLE.metalD)
      } else {
        dot(p, x + 5, y + 2, lit)
      }
      break
    }
    case KIND.hangar: {
      box(p, x, y + 1, 6, 3, 3, MAT.metal)
      for (let i = x; i < x + 6; i += 2) {
        dot(p, i, y - 2, ROLE.metalL)
      }
      rect(p, x + 2, y + 3, 2, 1, ROLE.padMark)
      break
    }
    case KIND.civic: {
      const top = box(p, x, y, w, d, h, era >= ERA.industrial ? MAT.wallRoof : MAT.stone)
      for (let i = x; i < x + w; i += 2) {
        vline(p, i, top + 1, top + h - 1, ROLE.wallD)
      }
      windows(p, x, top, w, h, 2, 2, lit, s.lit, s.seed)
      dome(p, x + 3, y - h + 1, 1, ROLE.accent, ROLE.accent, ROLE.accentD)
      break
    }
    default:
      break
  }
}
