import { drawNeutronStar } from './neutronStar'
import { copyPortrait, portraitFrame } from './portraitFrame'
import type { NeutronShown } from './remnantBook'
import { NEUTRON_PARTS } from './remnantLook'
import { TAU } from './remnantPaint'
import { motionStill } from './stars'

/* The ball's radius in a frame of 48 art pixels: a cold star fills it, one with light round it leaves the light its room. */
const RADIUS = { cold: 11.3, lit: 3, fan: 0.7, wings: 0.3 }
const AXIS_KEYS = 20
const PHASE_KEYS = 32

/* What the card draws of a neutron star: the entry the map and the close-up draw it from, and its axis. */
export interface NeutronPicture {
  axis: number
  shown: Readonly<NeutronShown>
}

export function neutronPortraitRadius(p: NeutronPicture): number {
  const { hot, fan, wings } = p.shown
  return RADIUS.cold + (RADIUS.lit + RADIUS.fan * fan + RADIUS.wings * wings - RADIUS.cold) * hot
}

/* A moving picture is drawn again by its time stamp; a still one has only the phase it stands at to tell it from another star's. */
export function neutronPictureKey(p: NeutronPicture, still = motionStill()): string {
  const phase = still ? Math.round((p.shown.phase / TAU) * PHASE_KEYS) : ''
  return `${NEUTRON_PARTS.map((part) => Math.round(p.shown[part] * 10)).join(',')}|${Math.round(p.shown.cool * 10)}|${Math.round(p.axis * AXIS_KEYS)}|${phase}`
}

export function renderNeutronPortrait(px: Uint8ClampedArray, art: number, radiusPx: number, picture: NeutronPicture, time = 0): void {
  const fb = portraitFrame(art)
  drawNeutronStar(fb, art / 2, art / 2, radiusPx, picture.axis, picture.shown, time)
  copyPortrait(fb, px)
}
