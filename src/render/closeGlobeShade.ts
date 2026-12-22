import { DEFAULT_TILT, globeLightInto, type GlobeLight } from './globeLight'
import type { DriftNow } from './relief/deckDrift'
import { VIEW_CT, VIEW_ST } from './closeGlobeTable'

/* What a globe is shaded from, filled in by whoever draws it (closeGlobe.ts, relief/smallGlobe.ts) and read by relief/reliefShade.ts and the layers painted over it. */
export const NO_CELLS = new Float32Array(0)
export const NO_BYTES = new Uint8Array(0)

export function closeLightInto(out: GlobeLight, light: { x: number; y: number }, axialTilt: number, season: number): GlobeLight {
  return globeLightInto(out, light, DEFAULT_TILT, axialTilt, season)
}

export interface Shading {
  R: number
  lx: number
  ly: number
  lz: number
  /* The cosine and sine of the axis' lean toward the viewer. */
  viewCt: number
  viewSt: number
  phX: number
  phY: number
  /* How far the ground's dither has moved along with the turning ground, in art pixels. */
  ride: number
  rotTurns: number
  /* Where the winds of a cloud deck have carried it. */
  drift: DriftNow
  W: number
  H: number
  code: Uint8Array
  cols: number
  rows: number
  /* Whether its clouds are drawn, how far round they have slid, and how far their dither has moved with them. */
  clouds: boolean
  cloudTurns: number
  cloudRide: number
  splash: Float32Array | undefined
  glow: Float32Array | undefined
  emScale: number
  lightOn: boolean
  lAlways: Float32Array
  lAlwaysCol: Uint8Array
  lNight: Float32Array
  lNightCol: Uint8Array
  cx: number
  cy: number
  cz: number
  compAmt: number
  ambient: number
  heat: number
  ringOn: boolean
  /* The density of the ring from its inner edge to its outer one (ringLook.ts). */
  ringTable: Float32Array
  ringInner: number
  ringOuter: number
  ringScale: number
  ringNy: number
  ringNz: number
  /* When set, the shading also writes each pixel's land cell, owner and light for a layer painted after it (the home world's views, render/worldGlobe.ts). */
  world: WorldTexels | null
}

export interface WorldTexels {
  /* Per pixel, written: the land cell (-1 on the atmosphere rim), its shown owner and the light. */
  cell: Int32Array
  owner: Uint8Array
  lit: Float32Array
  /* Read: the cell each texel of the map shows (null at cell resolution, or a plain scale while it is built) and each cell's shown owner. */
  cells: Uint16Array | null
  owners: Uint8Array
}

export function blankShading(): Shading {
  return {
    R: 1,
    lx: 0,
    ly: 0,
    lz: 1,
    viewCt: VIEW_CT,
    viewSt: VIEW_ST,
    phX: 0,
    phY: 0,
    ride: 0,
    rotTurns: 0,
    drift: { step: 0, a: 0, b: 0, shareA: 1 },
    W: 1,
    H: 1,
    code: new Uint8Array(1),
    cols: 1,
    rows: 1,
    clouds: false,
    cloudTurns: 0,
    cloudRide: 0,
    splash: undefined,
    glow: undefined,
    emScale: 1,
    lightOn: false,
    lAlways: NO_CELLS,
    lAlwaysCol: NO_BYTES,
    lNight: NO_CELLS,
    lNightCol: NO_BYTES,
    cx: 0,
    cy: 0,
    cz: 0,
    compAmt: 0,
    ambient: 0,
    heat: 0,
    ringOn: false,
    ringTable: NO_CELLS,
    ringInner: 0,
    ringOuter: 0,
    ringScale: 0,
    ringNy: 0,
    ringNz: 1,
    world: null,
  }
}
