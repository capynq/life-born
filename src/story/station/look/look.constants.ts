import { hex, ramp, type RGB } from '../../base/math'

/* The station's own measure: a cell is a cell of the picture, x to the right, y down, 0 on the axis where the node meets the drum. */
export const SHEET = { left: -330, top: -215, w: 730, h: 400 } as const

export const PLATE = ramp('#4a5068', '#767f98', '#a4adc0', '#cfd4dc')
export const STAINED = ramp('#5a3a30', '#8a4c36', '#b8663c', '#dd8f52')
export const FRAME = ramp('#2a2e40', '#474d64', '#6c7590', '#98a2ba')
export const PANE = ramp('#141830', '#1c2444', '#2a3764', '#566aa6')
export const BRASS = ramp('#4a3420', '#80592c', '#b9873e', '#ecc472')
export const CLOTH = ramp('#4a2a30', '#83413a', '#b45f48', '#d98a62')
export const WALL = ramp('#4c5566', '#687386', '#8791a0', '#a9b0b8')
export const PAPER: RGB = hex('#d8cdb2')
export const RAIL: RGB = hex('#d9a441')
export const SEAM: RGB = hex('#262a3a')
export const EDGE: RGB = hex('#05060c')

/* Where the light of her new star comes from, a little from behind; how the world below throws some of it back. */
export const LIGHT = {
  sun: { x: 0.62, y: -0.7, z: -0.2, c: [214, 226, 255] as RGB, by: 0.92 },
  back: { x: 0.35, y: 0.9, z: 0.15, c: [70, 92, 150] as RGB, by: 0.1 },
  dark: [9, 11, 20] as RGB,
  steps: 7,
} as const

export const LAMP = { c: [255, 172, 88] as RGB, r: 128 } as const
/* The lamp of the helmet: half of its opening, how far it reaches, and the light close about him. */
export const BEAM = { c: [255, 232, 190] as RGB, half: 0.46, soft: 0.42, r: 210, near: 34, rays: 192, fine: 768 } as const

/* How wide the wall is that one sees cut through, and how light it is there. */
export const CUT = { wide: 4, ink: hex('#8d97ad'), core: hex('#39405a') } as const
