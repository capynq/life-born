import { BAYER4 } from '../dither'
import type { SpriteBuffers } from '../closeGlobeSprite'
import type { Shading } from '../closeGlobeShade'
import type { Framebuffer } from '../framebuffer'
import { TAU } from '../globeLight'
import type { CloudView } from '../relief/cloudView'
import type { ReliefLook } from '../relief/reliefLook'

/* One globe as it stands on the framebuffer, for what is drawn over it each frame. */
export interface LivingFrame {
  fb: Framebuffer
  s: Shading
  buf: SpriteBuffers
  look: ReliefLook
  /* The pixel of the sprite the globe's middle sits on, and where the sprite's corner is. */
  half: number
  halfY: number
  ix: number
  iy: number
  clouds: CloudView | null
  /* The seconds of the clouds' clock. */
  seconds: number
  /* The player asked for less motion: nothing flashes, falls or flickers. */
  still: boolean
  /* How far a flare of its star is still felt, 0 to 1. */
  flare: number
}

/* A place on the globe as the viewer sees it: its middle, and its ways east and north, each as (right, up, near). */
export interface Spot {
  u: number
  v: number
  z: number
  eu: number
  ev: number
  ez: number
  nu: number
  nv: number
  nz: number
}

export const newSpot = (): Spot => ({ u: 0, v: 0, z: 1, eu: 1, ev: 0, ez: 0, nu: 0, nv: 1, nz: 0 })

type View = Pick<Shading, 'rotTurns' | 'viewCt' | 'viewSt'>

export function spotInto(out: Spot, s: View, lon: number, lat: number): Spot {
  const a = lon - s.rotTurns * TAU
  const ca = Math.cos(a)
  const sa = Math.sin(a)
  const cl = Math.cos(lat)
  const sl = Math.sin(lat)
  const { viewCt: ct, viewSt: st } = s
  out.u = cl * ca
  out.v = sl * ct + cl * sa * st
  out.z = -sl * st + cl * sa * ct
  out.eu = -sa
  out.ev = ca * st
  out.ez = ca * ct
  out.nu = -sl * ca
  out.nv = cl * ct - sl * sa * st
  out.nz = -cl * st - sl * sa * ct
  return out
}

export function litAt(s: Pick<Shading, 'lx' | 'ly' | 'lz'>, p: { u: number; v: number; z: number }): number {
  return p.u * s.lx + p.v * s.ly + p.z * s.lz
}

/* Whether the near half of a ring lies over this point of the globe. */
export function underRing(s: Shading, u: number, v: number, z: number, bayer: number): boolean {
  if (!s.ringOn || v <= 0) {
    return false
  }
  const depth = (-v * s.ringNy) / s.ringNz
  if (depth <= z) {
    return false
  }
  const rho = Math.sqrt(u * u + v * v + depth * depth)
  return rho > s.ringInner && rho < s.ringOuter && s.ringTable[((rho - s.ringInner) * s.ringScale + 0.5) | 0] > bayer
}

/* The framebuffer's index of a sprite pixel the globe's face covers, or -1 where it does not, a ring lies over it or it is out of view. */
export function facePixel(f: LivingFrame, px: number, py: number, u: number, v: number, z: number): number {
  const { fb, buf, s } = f
  const x = f.ix + px
  const y = f.iy + py
  if (px < 0 || py < 0 || px >= buf.size || py >= buf.size || x < 0 || y < 0 || x >= fb.width || y >= fb.height || buf.cover[py * buf.stride + px] === 0) {
    return -1
  }
  return s.ringOn && underRing(s, u, v, z, BAYER4[((y & 3) << 2) | (x & 3)]) ? -1 : y * fb.width + x
}
