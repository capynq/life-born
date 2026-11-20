import { DISCS, STAR_FORMATION } from '../../config'
import { defineFeature, type Feature } from '../../engine/feature'
import type { Region } from '../../engine/region'
import type { System } from '../../engine/systems'
import { Kind } from '../../sim/bodies'
import { buildMassGrid, pairsWithin } from '../../sim/neighbors'
import { ignite, isSettledDust } from '../accretion'
import { darkMassNear, haloViews } from '../halos/darkNear'
import { feedbackMask } from '../gasGrid'
import { salpeterMass } from './assembly'
import { formDiscStars } from './disc'
import { formJeans } from './jeans'
import { formGrid, localStats } from './grid'

export { formDiscStars, formGrid, salpeterMass }

const formationSystem: System = {
  id: 'starFormation.form',
  phase: 'post',
  order: 40,
  rateHz: 4,
  update(region: Region, dt: number): void {
    if (STAR_FORMATION.mode === 'grid') {
      formGrid(region, dt)
      return
    }
    if (STAR_FORMATION.mode === 'jeans') {
      formJeans(region, dt)
      return
    }
    const { bodies } = region
    const mask = feedbackMask(region)
    const period = region.period()
    const pairs = pairsWithin(
      bodies,
      (i) => isSettledDust(bodies, i) && (mask === null || mask[i] === 0),
      STAR_FORMATION.radius,
      period,
    )
    const { mass, sigma } = localStats(bodies, pairs)
    const probability = 1 - Math.exp(-dt / STAR_FORMATION.timescale)
    const minDark = STAR_FORMATION.minDarkMass
    const dark = minDark > 0 ? buildMassGrid(bodies, Kind.DarkMatter, STAR_FORMATION.darkRadius, period) : null
    const views = dark !== null ? haloViews(region) : []
    for (let i = 0; i < bodies.count; i++) {
      if (!isSettledDust(bodies, i)) {
        continue
      }
      const draw = region.rng.next()
      const eligible =
        mass[i] >= STAR_FORMATION.densityMass &&
        sigma[i] <= STAR_FORMATION.maxDispersion &&
        bodies.mass[i] >= STAR_FORMATION.minStarMass &&
        (mask === null || mask[i] === 0)
      if (
        eligible &&
        draw < probability &&
        (dark === null || darkMassNear(views, dark, bodies, bodies.x[i], bodies.y[i], STAR_FORMATION.darkRadius, period?.size ?? 0) >= minDark)
      ) {
        ignite(region, i, 'pairs')
      }
    }
  },
}

const discFormationSystem: System = {
  id: 'starFormation.disc',
  phase: 'post',
  order: 41,
  get rateHz(): number {
    return DISCS.starHz
  },
  update(region: Region, dt: number): void {
    formDiscStars(region, dt)
  },
}

export const discStarFormationFeature: Feature = defineFeature({
  id: 'starFormation.disc',
  systems: [discFormationSystem],
})

export const starFormationFeature: Feature = defineFeature({
  id: 'starFormation',
  systems: [formationSystem],
})
