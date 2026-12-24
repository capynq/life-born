import { DETAIL_PX, EDGE_ANGLES, EDGE_STEP_S, EDGE_WAVES, GIANT_ROUGH, SPIKES, isSwollen, STAR_KINDS, TONGUES } from './closeStar.constants'
import type { StarSurfaceLook } from './closeStarLook'
import { SmoothNoise } from './starField'

/* Where a star ends and how far its light reaches past that, by the angle round it: a giant's edge is rough, a hot star's light stands in spikes, a cooler one's in wide soft tongues. It shifts slowly with the stars' own clock. */

const TAU = 2 * Math.PI

export function detailOf(r: number): number {
  return Math.min(1, Math.max(0, (r - DETAIL_PX[0]) / (DETAIL_PX[1] - DETAIL_PX[0])))
}

export class StarEdge {
  readonly edge = new Float32Array(EDGE_ANGLES + 1)
  readonly rays = new Float32Array(EDGE_ANGLES + 1)
  /* The farthest any of it stands from the middle, in radii. */
  reach = 1
  /* The farthest its edge stands, and its longest light past that. */
  edgeMost = 1
  rayMost = 0
  private key = ''

  prepare(look: StarSurfaceLook, time: number): void {
    const step = Math.floor(time / EDGE_STEP_S)
    const key = `${look.kind}|${look.seed}|${step}`
    if (key === this.key) {
      return
    }
    this.key = key
    const at = step * EDGE_STEP_S
    const { rays } = STAR_KINDS[look.kind]
    const [lumps, wide, fine] = [0, 2, 4].map((salt) => new SmoothNoise(look.seed + salt))
    this.reach = 1
    this.edgeMost = 1
    this.rayMost = 0
    for (let i = 0; i <= EDGE_ANGLES; i++) {
      const a = ((i % EDGE_ANGLES) / EDGE_ANGLES) * TAU
      const x = Math.cos(a) * EDGE_WAVES.round
      const y = Math.sin(a) * EDGE_WAVES.round
      this.edge[i] = isSwollen(look.kind) ? 1 + 2 * GIANT_ROUGH * (lumps.at(x * EDGE_WAVES.lumps + EDGE_WAVES.lumpsFrom, y * EDGE_WAVES.lumps, at * EDGE_WAVES.lumpsPace) - 0.5) : 1
      const share = rays.spiky
        ? SPIKES.least + SPIKES.more * Math.pow(fine.at(x * EDGE_WAVES.fine, y * EDGE_WAVES.fine, EDGE_WAVES.spikesFrom + at * EDGE_WAVES.spikePace), SPIKES.sharp)
        : TONGUES.gain * Math.pow((TONGUES.wide * wide.at(x * EDGE_WAVES.wide, y * EDGE_WAVES.wide, at * EDGE_WAVES.widePace) + TONGUES.fine * fine.at(x * EDGE_WAVES.fine, y * EDGE_WAVES.fine, at * EDGE_WAVES.finePace)) * (TONGUES.up + TONGUES.side * Math.abs(Math.cos(a))), TONGUES.sharp)
      this.rays[i] = rays.least + rays.more * (rays.spiky ? share * SPIKES.share : share)
      this.edgeMost = Math.max(this.edgeMost, this.edge[i])
      this.rayMost = Math.max(this.rayMost, this.rays[i])
      this.reach = Math.max(this.reach, this.edge[i] + this.rays[i])
    }
  }
}
