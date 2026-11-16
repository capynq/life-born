import { STAR_FORMATION } from '../config'
import { defineFeature, type Feature } from '../engine/feature'
import type { Region } from '../engine/region'
import type { System } from '../engine/systems'
import type { Bodies } from '../sim/bodies'
import { buildMassGrid, massWithin, pairsWithin } from '../sim/neighbors'
import { Kind } from '../sim/bodies'
import { ignite, isSettledDust } from './accretion'

interface LocalStats {
  mass: Float64Array
  sigma: Float64Array
}

function localStats(bodies: Bodies, pairs: Uint32Array): LocalStats {
  const n = bodies.count
  const mass = new Float64Array(n)
  const px = new Float64Array(n)
  const py = new Float64Array(n)
  const sq = new Float64Array(n)
  const sigma = new Float64Array(n)
  for (let i = 0; i < n; i++) {
    if (isSettledDust(bodies, i)) {
      mass[i] = bodies.mass[i]
      px[i] = bodies.mass[i] * bodies.vx[i]
      py[i] = bodies.mass[i] * bodies.vy[i]
    }
  }
  for (let k = 0; k < pairs.length; k += 2) {
    const i = pairs[k]
    const j = pairs[k + 1]
    mass[i] += bodies.mass[j]
    px[i] += bodies.mass[j] * bodies.vx[j]
    py[i] += bodies.mass[j] * bodies.vy[j]
    mass[j] += bodies.mass[i]
    px[j] += bodies.mass[i] * bodies.vx[i]
    py[j] += bodies.mass[i] * bodies.vy[i]
  }
  for (let i = 0; i < n; i++) {
    if (mass[i] > 0) {
      px[i] /= mass[i]
      py[i] /= mass[i]
    }
  }
  for (let i = 0; i < n; i++) {
    if (isSettledDust(bodies, i)) {
      const dx = bodies.vx[i] - px[i]
      const dy = bodies.vy[i] - py[i]
      sq[i] = bodies.mass[i] * (dx * dx + dy * dy)
    }
  }
  for (let k = 0; k < pairs.length; k += 2) {
    const i = pairs[k]
    const j = pairs[k + 1]
    const dxi = bodies.vx[j] - px[i]
    const dyi = bodies.vy[j] - py[i]
    sq[i] += bodies.mass[j] * (dxi * dxi + dyi * dyi)
    const dxj = bodies.vx[i] - px[j]
    const dyj = bodies.vy[i] - py[j]
    sq[j] += bodies.mass[i] * (dxj * dxj + dyj * dyj)
  }
  for (let i = 0; i < n; i++) {
    if (mass[i] > 0) {
      sigma[i] = Math.sqrt(sq[i] / mass[i])
    }
  }
  return { mass, sigma }
}

const formationSystem: System = {
  id: 'starFormation.form',
  phase: 'post',
  order: 40,
  rateHz: 4,
  update(region: Region, dt: number): void {
    const { bodies } = region
    const pairs = pairsWithin(bodies, (i) => isSettledDust(bodies, i), STAR_FORMATION.radius)
    const { mass, sigma } = localStats(bodies, pairs)
    const probability = 1 - Math.exp(-dt / STAR_FORMATION.timescale)
    const minDark = STAR_FORMATION.minDarkMass
    const dark = minDark > 0 ? buildMassGrid(bodies, Kind.DarkMatter, STAR_FORMATION.darkRadius) : null
    for (let i = 0; i < bodies.count; i++) {
      if (!isSettledDust(bodies, i)) {
        continue
      }
      const draw = region.rng.next()
      const eligible =
        mass[i] >= STAR_FORMATION.densityMass &&
        sigma[i] <= STAR_FORMATION.maxDispersion &&
        bodies.mass[i] >= STAR_FORMATION.minStarMass
      if (
        eligible &&
        draw < probability &&
        (dark === null || massWithin(dark, bodies, bodies.x[i], bodies.y[i], STAR_FORMATION.darkRadius) >= minDark)
      ) {
        ignite(region, i)
      }
    }
  },
}

export const starFormationFeature: Feature = defineFeature({
  id: 'starFormation',
  systems: [formationSystem],
})
