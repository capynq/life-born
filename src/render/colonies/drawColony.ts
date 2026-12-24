import { COLONY_REACH, FACING_FROM, GREEN_DOMES, GROUND_FROM_PX, HALL_FROM_PX, LAST_LIGHT, LINES_LEFT, LINE_FROM_PX, MAT, MELT_REACH, NEAR, PLAN, SHELLS, SHOW_FROM, SHOW_SPREAD } from './colonies.constants'
import { beacon, block, dome, type Build } from './colonyBuildings'
import { ColonyPen, type ColonyFrame } from './colonyPen'
import { PART } from './colonyPlans'
import { grownAt, type ColonySite } from './colonySites'
import type { ColonyLook } from './colonyRule'
import { ruinTone, toneOf } from './colonyWorks'
import { C } from '../palette'

const pen = new ColonyPen()

function drawSite(f: ColonyFrame, site: ColonySite, grown: number, look: ColonyLook): void {
  if (!pen.over(f, site.place, COLONY_REACH)) {
    return
  }
  const { R } = f.s
  const { plan } = site
  const shell = plan === PLAN.desert ? SHELLS.sandy : SHELLS.white
  const inside = plan === PLAN.desert ? C.grass : C.cyan
  const build: Build = { hue: look.hue, plan, ruined: look.ruined, on: true }
  for (const part of site.parts) {
    if (part.from > grown || pen.spot(part.a, part.b) < FACING_FROM) {
      continue
    }
    const { kind } = part
    build.on = !look.ruined && part.own * LAST_LIGHT < look.lit
    pen.lights = build.on
    if (kind === PART.dome || kind === PART.block) {
      if (part.core || part.w * R >= SHOW_FROM + SHOW_SPREAD * part.own) {
        if (kind === PART.dome) {
          dome(pen, part, build, shell, part.core || part.own < GREEN_DOMES ? C.grass : inside)
        } else {
          block(pen, part, build)
        }
      }
      continue
    }
    if (kind === PART.tube || kind === PART.crack || kind === PART.bridge) {
      if (R * NEAR.size >= LINE_FROM_PX && !(look.ruined && part.own > LINES_LEFT)) {
        const is = kind === PART.tube ? MAT.tube : kind === PART.crack ? MAT.crack : MAT.bridge
        pen.line(part.a, part.b, part.w, part.h, is, kind === PART.tube ? MAT.tubeLamp : kind === PART.crack ? MAT.crackLamp : is)
      }
      continue
    }
    /* A sunk hall too small for its floor is a light like any other. */
    if (kind === PART.hall && part.w * R < HALL_FROM_PX) {
      if (part.core || part.w * R >= SHOW_FROM + SHOW_SPREAD * part.own) {
        dome(pen, part, build, SHELLS.warm, C.starPale)
      }
      continue
    }
    if (part.w * R < (kind === PART.melt ? HALL_FROM_PX * MELT_REACH : GROUND_FROM_PX)) {
      continue
    }
    const tone = toneOf(part, plan, R, build.on || look.ruined)
    if (tone !== null) {
      pen.lay(part.a, part.b, part.w, part.h, part.turn, look.ruined ? ruinTone(tone, part) : tone, kind !== PART.panels && kind !== PART.glass && kind !== PART.farm)
      if (kind === PART.hall && part.core && !look.ruined) {
        beacon(pen, part.a, part.b, part.w, look.hue, build.on)
      }
    }
  }
}

/* Stamps a world's colony on its globe, just shaded, its clouds already drawn: call between the ground and the rings, then `glow.shine` once the globe is on the framebuffer. */
export function stampColony(f: ColonyFrame, sites: readonly ColonySite[], look: ColonyLook): void {
  sites.forEach((site, k) => {
    const grown = grownAt(k, look.grown)
    if (grown >= 0) {
      drawSite(f, site, grown, look)
    }
  })
}
