import type { MetalBands } from '../galaxies/metalBands'
import type { Camera } from './camera'
import type { Framebuffer } from './framebuffer'
import { C } from './palette'
import { nearImage } from './period'
import { put } from './planetPrimitives'

const TAU = Math.PI * 2
const GHZ_INDEX = C.grass
const GHZ_ALPHA = 0.5
const DOT_SPACING_PX = 3
const MIN_RADIUS_PX = 4
const MAX_DOTS = 2400

/* The selected galaxy's habitable band in world units: where its stars were born rich enough in metals for rocky worlds. */
export interface GhzRing {
  x: number
  y: number
  inner: number
  outer: number
  period: number
}

function dottedCircle(fb: Framebuffer, cx: number, cy: number, r: number, alpha: number): void {
  if (r < MIN_RADIUS_PX) {
    return
  }
  const dots = Math.min(MAX_DOTS, Math.ceil((TAU * r) / DOT_SPACING_PX))
  for (let k = 0; k < dots; k++) {
    const angle = (TAU * k) / dots
    put(fb, cx + r * Math.cos(angle), cy + r * Math.sin(angle), GHZ_INDEX, alpha)
  }
}

/* Two faint dotted green circles at the band's edges. Decorative and dim on purpose, so they never read as an orbit or a border. */
/* The ring for a galaxy's band, in world units around its centre. It is drawn only under the planet rule (?metals=planets): without it rocky worlds form whatever the metals, and a habitable band would mark nothing. */
export function ghzRingOf(bands: Pick<MetalBands, 'band' | 'r50'> | null, x: number, y: number, period: number, planetRule: boolean): GhzRing | undefined {
  if (!planetRule || bands === null || bands.band === null) {
    return undefined
  }
  return { x, y, inner: bands.band.inner * bands.r50, outer: bands.band.outer * bands.r50, period }
}

export function drawGhzRing(fb: Framebuffer, camera: Camera, look: GhzRing, fade: number): void {
  const alpha = GHZ_ALPHA * fade
  if (alpha <= 0) {
    return
  }
  const sx = camera.worldToScreenX(nearImage(look.x, camera.x, look.period))
  const sy = camera.worldToScreenY(nearImage(look.y, camera.y, look.period))
  if (look.inner > 0) {
    dottedCircle(fb, sx, sy, look.inner * camera.zoom, alpha)
  }
  dottedCircle(fb, sx, sy, look.outer * camera.zoom, alpha)
}
