import { ART_SCALE } from '../config'
import { FIRST_LIGHT_RADIUS_PX, FIRST_LIGHT_RGB, firstLightAlpha, type FirstLightPose } from './opening'
import type { BangShow } from './bang/bangShow'
import type { BangView } from './bang/bangView'
import { bangTiles } from './bang/bangTiles'
import { drawSingularityPoint, pullSky, type SingularityPose } from './bang/singularity'
import type { Camera } from './camera'
import type { CloudLayer } from './cloudLayer'
import type { Framebuffer } from './framebuffer'
import { C } from './palette'
import { fadeSet, frameHash } from './sceneMath'

const FIRST_LIGHT_STAR_EMIT = 2

/* The Big Bang as this frame shows it: nothing of it is drawn once it is over. */
export interface BangScene {
  show: BangShow
  view: BangView
  age: number
  calm: boolean
}

/* The waiting point; with only the far sky drawn, so a press can pull that in. */
export function drawWaiting(fb: Framebuffer, pose: SingularityPose): void {
  if (!pose.calm) {
    pullSky(fb, pose.x, pose.y, pose.gather)
  }
  drawSingularityPoint(fb, pose, bangTiles.smooth)
}

export function drawFirstLight(fb: Framebuffer, camera: Camera, pose: FirstLightPose, clouds: CloudLayer | null, grain: number): void {
  const alpha = firstLightAlpha(pose.age)
  if (alpha <= 0) {
    return
  }
  const sx = camera.worldToScreenX(pose.x)
  const sy = camera.worldToScreenY(pose.y)
  if (clouds !== null) {
    clouds.setSpot(sx, sy, FIRST_LIGHT_RADIUS_PX / ART_SCALE, alpha, FIRST_LIGHT_RGB)
  } else {
    ditherGlow(fb, sx, sy, FIRST_LIGHT_RADIUS_PX / ART_SCALE, C.starPale, alpha, grain)
  }
  const px = Math.round(sx)
  const py = Math.round(sy)
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const centre = dx === 0 && dy === 0
      fadeSet(fb, px + dx, py + dy, C.starPale, centre ? Math.min(1, alpha * 2) : alpha)
    }
  }
  fb.emit(px, py, C.starPale, alpha * FIRST_LIGHT_STAR_EMIT)
}

function ditherGlow(fb: Framebuffer, cx: number, cy: number, radius: number, index: number, strength: number, grain: number): void {
  const x0 = Math.max(0, Math.floor(cx - radius))
  const x1 = Math.min(fb.width - 1, Math.ceil(cx + radius))
  const y0 = Math.max(0, Math.floor(cy - radius))
  const y1 = Math.min(fb.height - 1, Math.ceil(cy + radius))
  for (let y = y0; y <= y1; y++) {
    const dy = y + 0.5 - cy
    for (let x = x0; x <= x1; x++) {
      const dx = x + 0.5 - cx
      const t = 1 - Math.sqrt(dx * dx + dy * dy) / radius
      if (t > 0 && strength * t * t * (3 - 2 * t) > frameHash(x, y, grain)) {
        fb.set(x, y, index)
      }
    }
  }
}
