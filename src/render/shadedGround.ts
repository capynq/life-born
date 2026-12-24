import type { Shading } from './closeGlobeShade'
import { ensureSprite, type SpriteBuffers } from './closeGlobeSprite'
import { sameGround, type FrameKey } from './closeGlobeKey'
import type { GroundView } from './relief/groundView'
import { shadeRelief } from './relief/reliefShade'
import type { ReliefLook } from './relief/reliefLook'
import type { SpriteTable } from './closeGlobeTable'

/* A globe's ground as it was shaded, before the towns and a world's views were painted on it: while only those change (LB-142) it is laid down again instead of being shaded anew. */
export class ShadedGround {
  private key: FrameKey | null = null
  private index = new Uint8Array(0)
  private glow = new Float32Array(0)
  private glows = false
  private laid = false

  /* Clears the sprite for a new picture, or gives it the ground it had; true for the second. */
  lay(buf: SpriteBuffers, key: FrameKey): boolean {
    this.laid = sameGround(this.key, key)
    if (!this.laid) {
      ensureSprite(buf, 2 * key.half)
      return false
    }
    buf.index.set(this.index)
    if (this.glows) {
      buf.emissive.set(this.glow)
    } else if (buf.live) {
      buf.emissive.fill(0)
    }
    buf.live = this.glows
    return true
  }

  /* Lets go of the ground, for a globe nobody draws: its next picture is shaded anew. */
  free(): void {
    this.key = null
    this.index = new Uint8Array(0)
    this.glow = new Float32Array(0)
  }

  /* Shades the ground unless it was laid down, and keeps it for a world with a people (`keep`). A ring drawn over it, or a view whose cells are still rough, is made anew each time. */
  shade(table: SpriteTable, s: Shading, look: ReliefLook, view: GroundView, buf: SpriteBuffers, key: FrameKey, keep: boolean): void {
    if (this.laid) {
      return
    }
    shadeRelief(table, s, look, view, buf)
    const rough = s.world !== null && s.world.cells === null && s.W > s.cols
    this.key = !keep || s.ringOn || rough ? null : key
    if (this.key !== null) {
      if (this.index.length !== buf.index.length) {
        this.index = new Uint8Array(buf.index.length)
      }
      this.index.set(buf.index)
      this.glows = buf.live
      if (this.glows && this.glow.length !== buf.emissive.length) {
        this.glow = new Float32Array(buf.emissive.length)
      }
      if (this.glows) {
        this.glow.set(buf.emissive)
      }
    }
  }
}
