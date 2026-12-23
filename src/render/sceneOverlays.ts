import type { Camera } from './camera'
import type { Framebuffer } from './framebuffer'
import { C } from './palette'
import { ring } from './raster'
import { fadeSet, markerPx, markerReachPx } from './sceneMath'
import type { BodyMarker } from './sceneState'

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

export function drawSelected(fb: Framebuffer, marker: BodyMarker, camera: Camera, realTime: number, close: number): void {
  if (close <= 0) {
    return
  }
  if (marker.twin !== undefined) {
    drawSelected(fb, marker.twin, camera, realTime, close)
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
  if (marker.twin !== undefined) {
    drawHover(fb, marker.twin, camera, close)
  }
  const radius = markerReachPx(markerPx(marker, camera), HOVER_PAD, HOVER_MIN_REACH)
  ring(fb, camera.worldToScreenX(marker.x), camera.worldToScreenY(marker.y), radius - RING_HALF_THICKNESS, radius + RING_HALF_THICKNESS, C.steel, HOVER_DENSITY * close)
}
