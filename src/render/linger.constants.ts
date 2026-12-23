import type { NebulaeLevel } from './cloudLayer'

/* How a dead star's cloud stays on in its galaxy once its lively seconds are over (LB-134). Lives are in the sim's own seconds, which pass once a second at the default clock; sizes are art pixels. */
export const LIFE = { from: 90, span: 60, largeShare: 0.25, largeFrom: 180, largeSpan: 60 } as const
export const LIFE_MAX_S = LIFE.largeFrom + LIFE.largeSpan
/* However fast the clock, a whole life takes at least this long to watch. */
export const LIFE_WALL_S = 12

/* The lively look hands over to the settled one between these ages of the death's own clock. */
export const SETTLE: readonly [number, number] = [3.2, 7]
/* By this share of the way the settled gas is all there, before the lively light is quite gone, so no dip shows between them. */
export const SETTLED_FULL = 0.5
/* A shell the view is already inside settles at once, from these ages on. */
export const SETTLE_INSIDE: readonly [number, number] = [0.3, 1.6]
/* A cloud smaller than this on the screen, half span in art pixels, is a speck and not a shape, and goes. */
export const TINY_PX: readonly [number, number] = [2.5, 7]
export const MARK_PX: readonly [number, number] = [12, 26]
/* From outside a cloud is an object to look at; as it outgrows the view (its radius as a share of the view's half diagonal) only its faint gas is left. */
export const INSIDE: readonly [number, number] = [0.55, 1.6]

/* `body` thickens a cloud's gas: at a few art pixels its threads are too thin to read as a shape. */
export interface SettledLook {
  tone: number
  worn: number
  body: number
}
export const AS_MARK: SettledLook = { tone: 0.95, worn: 0.06, body: 1.7 }
export const ON_MAP: SettledLook = { tone: 0.7, worn: 0.14, body: 1 }
export const FROM_INSIDE: SettledLook = { tone: 0.25, worn: 0.46, body: 1 }
export const SETTLED_GLOW = 0.22
export const SETTLED_COOL = 0.8
export const SETTLED_HAZE = 0.1
/* It holds until this share of its life, then wears away thread by thread to the end. */
export const THIN_FROM = 0.45

/* The Nebulae setting: Off lets a cloud go after its lively seconds, as the haze goes. */
export const LINGER_AT: Record<NebulaeLevel, number> = { off: 0, low: 0.75, normal: 1, vivid: 1.25 }

export const GALAXY_CAP = 7
export const TOTAL_CAP = 40
export const STORE_CAP = 96
/* A cloud that stands keeps its place against one this little fresher, so two do not take turns. */
export const KEEP_EDGE = 0.06
export const COME_S = 1.5
export const GO_S = 5
export const REFRESH_S = 0.5
export const HOME_REACH = 1.3

export const LIFE_SALT = 0x6c66
