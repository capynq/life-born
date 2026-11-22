import type { HudInfo } from './hud'

/* One name for each late era, shared by the HUD, the title card, the timeline and the toast. */
export const ERA_TITLES = { peak: 'Peak star birth', waning: 'Star birth waning', dim: 'The long dim' } as const

export const ERA_NAMES = [
  'ERA · DARK AGES',
  'ERA · FIRST STARS',
  'ERA · GALAXIES',
  'ERA · WORLDS',
  `ERA · ${ERA_TITLES.peak.toUpperCase()}`,
  `ERA · ${ERA_TITLES.waning.toUpperCase()}`,
  `ERA · ${ERA_TITLES.dim.toUpperCase()}`,
] as const

export const LATE_RANK_FROM = 4

type EraInfo = Pick<HudInfo, 'starCount' | 'galaxyCount' | 'habitableCount'>

export function eraRank(info: EraInfo): number {
  if (info.habitableCount > 0) {
    return 3
  }
  if (info.galaxyCount > 0) {
    return 2
  }
  if (info.starCount > 0) {
    return 1
  }
  return 0
}

export function eraLabel(info: EraInfo): string {
  return ERA_NAMES[eraRank(info)]
}

export class EraLatch {
  private rank = 0

  observe(info: EraInfo): number {
    this.rank = Math.max(this.rank, eraRank(info))
    return this.rank
  }

  name(late = 0): string {
    return ERA_NAMES[Math.max(this.rank, late)]
  }

  reset(): void {
    this.rank = 0
  }
}
