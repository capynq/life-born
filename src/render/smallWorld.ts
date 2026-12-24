import type { RingSpec } from '../surface/rings'
import { bayer } from './dither'
import type { CloseDrawOptions } from './closeGlobe'
import type { CloseBodyRig } from './closeBodyRig'
import type { Light } from './closeFrame'
import type { Framebuffer } from './framebuffer'
import type { Look } from './planetGeometry'
import { C } from './palette'
import { emitDisc } from './raster'
import { drawSmallRing, smallRingReach } from './smallRing'
import { FLAT_LIGHT_FLAT, FLAT_LIGHT_Z, FLAT_LIT_FROM, FLAT_NIGHT, FULL_RING_PX, MAP_GLOBE_MAX_PX, RING_FROM_PX, SMALL_RING_PX, LAVA_GLOW, LAVA_GLOW_PAD_PX, TINY_GLOBE_FROM_ZOOM, TINY_LIT_FROM, TINY_WORLD_PX } from './smallWorld.constants'
import { WORLD_FROM_ALPHA } from './systemSpace.constants'
import { drawShared } from './withAlpha'

/* Whether a planet wears its own surface, or its class's two tones: in a system still fading in, and for the smallest worlds of a wide view, on the map and in a glide alike. */
export function wearsGlobe(r: number, zoom: number, alpha: number): boolean {
  return alpha >= WORLD_FROM_ALPHA && (r >= TINY_WORLD_PX || zoom >= TINY_GLOBE_FROM_ZOOM)
}

/* Whether a world of the system view is drawn from its globe: past that size its close-up has it. */
export function globeOnMap(r: number, zoom: number, alpha: number): boolean {
  return r <= MAP_GLOBE_MAX_PX && wearsGlobe(r, zoom, alpha)
}

/* How far a world is drawn from its centre at radius `r`, its ring included. */
export function worldReachPx(r: number, ring: RingSpec | null): number {
  return ring === null || r < RING_FROM_PX ? r : smallRingReach(ring, r)
}

function drawRinged(fb: Framebuffer, cx: number, cy: number, r: number, ring: RingSpec, light: Light, world: () => void): void {
  if (r >= RING_FROM_PX) {
    drawSmallRing(fb, cx, cy, r, ring, light, false)
  }
  world()
  if (r >= RING_FROM_PX) {
    drawSmallRing(fb, cx, cy, r, ring, light, true)
  }
}

/* A world at any size, on the map and past Z0 alike: its own globe (closeGlobe.ts), lit from its star, `share` of its pixels let through. So the picture that grows into the close-up is the one that was there. Only a small ring differs: solid, then dissolving into the globe's own bands. `ringShare` is how much of its ring has come out of the disc it was born with. */
export function drawWorld(fb: Framebuffer, x: number, y: number, r: number, rig: CloseBodyRig, light: Light, time: number, share: number, draw?: CloseDrawOptions, ringShare = 1): void {
  if (r < TINY_WORLD_PX) {
    drawFlatWorld(fb, x, y, r, rig.day, false, null, light, share)
    if (rig.glows) {
      drawLavaGlow(fb, x, y, r, share)
    }
    return
  }
  const cx = Math.round(x)
  const cy = Math.round(y)
  const held = rig.slot.current?.rings ?? null
  const ring = ringShare > 0 ? held : null
  const reach = Math.ceil(worldReachPx(r, ring)) + 3
  drawShared(fb, cx, cy, reach, share, () => {
    const bare = (): void => {
      rig.small.draw(fb, cx, cy, r, rig.ringless, light, time, draw)
    }
    if (held !== null && ringShare < 1) {
      bare()
      if (ring !== null) {
        drawDissolved(fb, cx, cy, reach, ringShare, () => {
          if (r >= FULL_RING_PX) {
            rig.globe.draw(fb, cx, cy, r, rig.slot, light, time, draw)
          } else {
            drawRinged(fb, cx, cy, r, ring, light, bare)
          }
        })
      }
      return
    }
    const own = (): void => {
      rig.globe.draw(fb, cx, cy, r, rig.slot, light, time, draw)
    }
    if (ring === null || r >= FULL_RING_PX) {
      own()
      return
    }
    drawRinged(fb, cx, cy, r, ring, light, bare)
    if (r > SMALL_RING_PX) {
      const mix = (r - SMALL_RING_PX) / (FULL_RING_PX - SMALL_RING_PX)
      drawDissolved(fb, cx, cy, reach, mix, own)
    }
  })
}

let under = new Uint8Array(0)

/* `draw` over what is there, `mix` of its pixels: the inner of two dissolves, so it keeps a buffer of its own. */
function drawDissolved(fb: Framebuffer, cx: number, cy: number, reach: number, mix: number, draw: () => void): void {
  const size = 2 * reach + 1
  if (under.length < size * size) {
    under = new Uint8Array(size * size)
  }
  const each = (visit: (o: number, k: number, px: number, py: number) => void): void => {
    for (let j = 0; j < size; j++) {
      const py = cy - reach + j
      for (let i = 0; i < size && py >= 0 && py < fb.height; i++) {
        const px = cx - reach + i
        if (px >= 0 && px < fb.width) {
          visit(py * fb.width + px, j * size + i, px, py)
        }
      }
    }
  }
  each((o, k) => {
    under[k] = fb.pixels[o]
  })
  draw()
  each((o, k, px, py) => {
    if (mix <= bayer(px, py)) {
      fb.pixels[o] = under[k]
    }
  })
}

/* A lava world drawn flat glows as its globe would. */
export function drawLavaGlow(fb: Framebuffer, x: number, y: number, r: number, share: number): void {
  emitDisc(fb, x, y, r + LAVA_GLOW_PAD_PX, C.lava, LAVA_GLOW * share)
}

/* A world whose surface is still to be made, or too many of them: its class's two tones in the globe's light, a giant in bands, with its ring. */
export function drawFlatWorld(fb: Framebuffer, x: number, y: number, r: number, look: Look, banded: boolean, ring: RingSpec | null, light: Light, alpha: number): void {
  const cx = Math.round(x)
  const cy = Math.round(y)
  const reach = Math.ceil(r)
  const world = (): void => {
    for (let row = -reach; row < reach; row++) {
      const dy = row + 0.5
      for (let column = -reach; column < reach; column++) {
        const dx = column + 0.5
        const d2 = dx * dx + dy * dy
        if (d2 > r * r) {
          continue
        }
        const wide = r + 0.35
        const face = Math.sqrt(Math.max(0, 1 - d2 / (wide * wide)))
        const lit = (FLAT_LIGHT_FLAT * (dx * light.x + dy * light.y)) / wide + FLAT_LIGHT_Z * face
        const pale = banded ? (row & 1) === 0 : lit > FLAT_LIT_FROM
        fb.set(cx + column, cy + row, r < TINY_WORLD_PX ? (dx * light.x + dy * light.y > TINY_LIT_FROM ? look.lit : look.shade) : lit <= 0 ? FLAT_NIGHT : pale ? look.lit : look.shade)
      }
    }
  }
  drawShared(fb, cx, cy, Math.ceil(worldReachPx(r, ring)) + 1, alpha, () => {
    if (ring === null) {
      world()
    } else {
      drawRinged(fb, cx, cy, r, ring, light, world)
    }
  })
}
