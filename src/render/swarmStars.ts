import { bayer } from './dither'
import type { Framebuffer } from './framebuffer'
import { RAMP } from './palette'
import { SWARM_HALO_BASE, SWARM_HALO_DERELICT, SWARM_HALO_GAIN, SWARM_HALO_GROW, SWARM_HALO_INNER, SWARM_HALO_R, SWARM_HALO_RIM, SWARM_WINE, SWARM_WINE_FROM } from './swarmStar.constants'
import type { CivScene, SwarmLook } from './territoryScene'

const NONE: ReadonlyMap<number, SwarmLook> = new Map()

/* The core colour of a star with a swarm: down the star ramp by the share caught (a full half takes any star to deep red), then the wine red from a half on. */
export function swarmCore(tone: number, swarm: number): number {
  if (swarm >= SWARM_WINE_FROM) {
    return SWARM_WINE
  }
  const t = Math.max(0, tone * (1 - swarm / SWARM_WINE_FROM))
  return RAMP.star[Math.round(Math.min(1, t) * (RAMP.star.length - 1))]
}

/* The swarmed stars of one draw (W5): the scene's swarms by host body id, and where each was drawn, for the civilisations view's infrared halo. */
export class SwarmStars {
  private swarms: ReadonlyMap<number, SwarmLook> = NONE
  private readonly drawn: number[] = []

  begin(civ: CivScene | undefined): void {
    this.swarms = civ?.swarms ?? NONE
    this.drawn.length = 0
  }

  of(starId: number): number {
    return this.swarms.size === 0 ? 0 : (this.swarms.get(starId)?.swarm ?? 0)
  }

  note(sx: number, sy: number, starId: number): void {
    const look = this.swarms.get(starId)
    if (look !== undefined) {
      this.drawn.push(sx, sy, look.swarm, look.civ < 0 ? SWARM_HALO_DERELICT : 1)
    }
  }

  /* After the civilisations view has dimmed the art: a dull dithered disc round each swarmed star drawn, and its core again in wine red, so a dynasty's swarmed stars read as a dim red patch. */
  drawHalos(fb: Framebuffer, alpha: number): void {
    if (alpha <= 0) {
      return
    }
    const d = this.drawn
    for (let k = 0; k + 3 < d.length; k += 4) {
      const cx = Math.round(d[k])
      const cy = Math.round(d[k + 1])
      const swarm = d[k + 2]
      const r = SWARM_HALO_R + SWARM_HALO_GROW * swarm
      const peak = alpha * d[k + 3] * (SWARM_HALO_BASE + SWARM_HALO_GAIN * swarm)
      const reach = Math.ceil(r)
      for (let y = cy - reach; y <= cy + reach; y++) {
        for (let x = cx - reach; x <= cx + reach; x++) {
          const dist = Math.hypot(x - cx, y - cy)
          if (dist >= r || x < 0 || y < 0 || x >= fb.width || y >= fb.height) {
            continue
          }
          if (peak * (1 - dist / r) > bayer(x, y)) {
            fb.set(x, y, dist < r * SWARM_HALO_INNER ? SWARM_WINE : SWARM_HALO_RIM)
          }
        }
      }
      if (cx >= 0 && cy >= 0 && cx < fb.width && cy < fb.height) {
        fb.set(cx, cy, SWARM_WINE)
      }
    }
  }
}
