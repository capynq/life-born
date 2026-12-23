import type { Climate, Surface } from '../surface/types'
import type { WorldFacts } from './living/livingWorld'
import { PortraitSurface } from './surfaceSlot'

/* A world's slot read without its rings, for the sizes where the ring is drawn by itself (smallRing.ts). */
export class RinglessSlot extends PortraitSurface {
  private source: Surface | null = null
  private stripped: Surface | null = null

  constructor(private readonly of: PortraitSurface) {
    super()
  }

  override get current(): Surface | null {
    const now = this.of.current
    if (now !== this.source) {
      this.source = now
      this.stripped = now === null ? null : { ...now, rings: undefined }
    }
    return this.stripped
  }

  override get climateMap(): Climate | null {
    return this.of.climateMap
  }

  override get facts(): WorldFacts | null {
    return this.of.facts
  }

  override get day(): number {
    return this.of.day
  }

  override get locked(): boolean {
    return this.of.locked
  }

  override get tilt(): number {
    return this.of.tilt
  }

  override orbitSeasonAt(gameTime: number): number {
    return this.of.orbitSeasonAt(gameTime)
  }
}
