import { IDLE_RING_PERIOD, SINGULARITY_HOVER_GLOW, singularityRings, type BangLook, type SingularityLook } from './bangFx'
import type { Camera } from './camera'
import type { Framebuffer } from './framebuffer'
import { C } from './palette'
import { ditherCircle, emitDisc, fillCircle, ring } from './raster'
import { fadeSet, markerPx, markerReachPx } from './sceneMath'
import type { BodyMarker } from './sceneState'

const SINGULARITY_DISC_RADIUS = 18
const SINGULARITY_CORE_RADIUS = 2
const SINGULARITY_DITHER_RADIUS = 4
const SINGULARITY_SPARKLE_BASE = 6
const SPARKLE_COUNT = 4
const RING_HALF_THICKNESS = 0.5
const RING_CORE_PAD_PX = 2
const BRACKET_LENGTH = 3
const BRACKET_MIN_REACH = 4
const BRACKET_PAD = RING_CORE_PAD_PX
const BRACKET_PULSE_RATE = 3
const HOVER_MIN_REACH = 3
const HOVER_PAD = RING_CORE_PAD_PX
const HOVER_DENSITY = 0.5
const RIDE_MIN_REACH = 6
const RIDE_PAD = 3
const RIDE_LENGTH = 4

export function drawSingularity(fb: Framebuffer, camera: Camera, t: number, look: SingularityLook | undefined): void {
  const cx = camera.worldToScreenX(0)
  const cy = camera.worldToScreenY(0)
  const gather = look?.gather ?? 0
  const hover = look?.hover ?? 0
  const rings = look?.rings ?? singularityRings(t / IDLE_RING_PERIOD, 0, false)

  ditherCircle(fb, cx, cy, SINGULARITY_DITHER_RADIUS, C.void, C.starWhiteBlue, 0.45)
  const discStrength = 1.4 + 0.5 * Math.sin(t * 2.1)
  const glow = (discStrength + (3 - discStrength) * gather) * (1 + SINGULARITY_HOVER_GLOW * hover)
  emitDisc(fb, cx, cy, SINGULARITY_DISC_RADIUS, C.starWhiteBlue, glow * (1 - hover))
  emitDisc(fb, cx, cy, SINGULARITY_DISC_RADIUS, C.white, glow * hover)
  fillCircle(fb, cx, cy, SINGULARITY_CORE_RADIUS, C.white)

  const idleOrbit = SINGULARITY_SPARKLE_BASE + Math.sin(t * 1.3)
  const orbit = idleOrbit + (1 - idleOrbit) * gather
  const spin = t * (0.7 + 4 * gather)
  for (let k = 0; k < SPARKLE_COUNT; k++) {
    const angle = spin + (k * Math.PI) / 2
    fb.set(Math.round(cx + Math.cos(angle) * orbit), Math.round(cy + Math.sin(angle) * orbit), C.ice)
  }

  for (const r of rings) {
    const radius = r.radius * (1 - 0.5 * gather)
    ring(fb, cx, cy, radius - RING_HALF_THICKNESS, radius + RING_HALF_THICKNESS, C.cyan, r.density)
  }
}

export function drawBang(fb: Framebuffer, camera: Camera, look: BangLook): void {
  const cx = camera.worldToScreenX(0)
  const cy = camera.worldToScreenY(0)
  if (look.glow !== null && look.glow.radius > 0 && look.glow.strength > 0) {
    emitDisc(fb, cx, cy, look.glow.radius, C.starWhiteBlue, look.glow.strength)
  }
  for (const r of look.rings) {
    ring(fb, cx, cy, r.radius - r.thickness / 2, r.radius + r.thickness / 2, C.ice, r.density)
  }
}

export function drawSelected(fb: Framebuffer, marker: BodyMarker, camera: Camera, realTime: number, close: number): void {
  if (close <= 0) {
    return
  }
  const cx = camera.worldToScreenX(marker.x)
  const cy = camera.worldToScreenY(marker.y)
  const pulse = Math.round(Math.sin(realTime * BRACKET_PULSE_RATE))
  const reach = markerReachPx(markerPx(marker, camera), BRACKET_PAD, BRACKET_MIN_REACH) + pulse
  for (let sy = -1; sy <= 1; sy += 2) {
    for (let sx = -1; sx <= 1; sx += 2) {
      const cornerX = Math.round(cx + sx * reach)
      const cornerY = Math.round(cy + sy * reach)
      for (let k = 0; k < BRACKET_LENGTH; k++) {
        fadeSet(fb, cornerX - sx * k, cornerY, C.ice, close)
        fadeSet(fb, cornerX, cornerY - sy * k, C.ice, close)
      }
    }
  }
}

/* The dim corner brackets of a tour stop: still, steel and apart from the pulsing ice brackets of a selection. */
export function drawRide(fb: Framebuffer, marker: BodyMarker, camera: Camera, close: number): void {
  if (close <= 0) {
    return
  }
  const cx = camera.worldToScreenX(marker.x)
  const cy = camera.worldToScreenY(marker.y)
  const reach = markerReachPx(markerPx(marker, camera), RIDE_PAD, RIDE_MIN_REACH)
  for (let sy = -1; sy <= 1; sy += 2) {
    for (let sx = -1; sx <= 1; sx += 2) {
      const cornerX = Math.round(cx + sx * reach)
      const cornerY = Math.round(cy + sy * reach)
      for (let k = 0; k < RIDE_LENGTH; k++) {
        fadeSet(fb, cornerX - sx * k, cornerY, C.steel, close)
        fadeSet(fb, cornerX, cornerY - sy * k, C.steel, close)
      }
    }
  }
}

export function drawHover(fb: Framebuffer, marker: BodyMarker, camera: Camera, close: number): void {
  if (close <= 0) {
    return
  }
  const radius = markerReachPx(markerPx(marker, camera), HOVER_PAD, HOVER_MIN_REACH)
  ring(fb, camera.worldToScreenX(marker.x), camera.worldToScreenY(marker.y), radius - RING_HALF_THICKNESS, radius + RING_HALF_THICKNESS, C.steel, HOVER_DENSITY * close)
}
