import { FAMILY_COUNT } from './types'

/* The Closer view's colours (design 5.1, 5.3). The renderer writes roles, not colours, into a Framebuffer; a style's table resolves each role to RGB, by day or by night. So one drawing serves both, night is a second table, and the per-civ hue shift is a table built once per style. The game palette is never touched: W4 composites the resolved RGBA. */
export const ROLE = {
  deep: 0,
  sea: 1,
  shallow: 2,
  foam: 3,
  sand: 4,
  land0: 5,
  land1: 6,
  land2: 7,
  hill: 8,
  hillDark: 9,
  rock: 10,
  snow: 11,
  river: 12,
  fieldA: 13,
  fieldB: 14,
  fieldDry: 15,
  tree: 16,
  treeDark: 17,
  path: 18,
  road: 19,
  roadLine: 20,
  rail: 21,
  roofL: 22,
  roof: 23,
  roofD: 24,
  wallL: 25,
  wall: 26,
  wallD: 27,
  accent: 28,
  accentD: 29,
  metalL: 30,
  metal: 31,
  metalD: 32,
  glassL: 33,
  glass: 34,
  glassD: 35,
  glow: 36,
  glowD: 37,
  winDark: 38,
  shadow: 39,
  smoke: 40,
  smokeD: 41,
  fire: 42,
  fireD: 43,
  beacon: 44,
  flame: 45,
  steam: 46,
  rubble: 47,
  rubbleD: 48,
  scorch: 49,
  ash: 50,
  ejecta: 51,
  moss: 52,
  vine: 53,
  dust: 54,
  grave: 55,
  iceL: 56,
  ice: 57,
  iceD: 58,
  iceCrack: 59,
  vent: 60,
  kelp: 61,
  kelpD: 62,
  sky: 63,
  skyD: 64,
  hull: 65,
  sail: 66,
  timber: 67,
  timberD: 68,
  stone: 69,
  stoneD: 70,
  brick: 71,
  brickD: 72,
  concrete: 73,
  concreteD: 74,
  garden: 75,
  pad: 76,
  padMark: 77,
  tether: 78,
  ringLine: 79,
  mud: 80,
  water2: 81,
  /* Lit windows by era of light (design 5.3): firelight, sodium, white, cyan white, violet white. Dark glass by day. */
  lit0: 82,
  lit1: 83,
  lit2: 84,
  lit3: 85,
  lit4: 86,
} as const
export const ROLE_COUNT = 87

export type Rgb = readonly [number, number, number]

/* The light class of an era's windows. */
export function lightRole(era: number): number {
  return era <= 3 ? ROLE.lit0 : era === 4 ? ROLE.lit1 : era === 5 ? ROLE.lit2 : era === 6 ? ROLE.lit3 : ROLE.lit4
}

function hex(h: string): Rgb {
  return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]
}

/* Per family: roof, wall, ground accent, window light, metal, late glow (design 5.1), and the ground it stands on. */
interface FamilyInk {
  roof: string
  wall: string
  accent: string
  light: string
  metal: string
  glow: string
  land: [string, string, string]
  hill: string
  tree: string
  field: [string, string]
  sea: [string, string, string]
  sand: string
}

const INKS: readonly FamilyInk[] = [
  { roof: '#b9563c', wall: '#e3dcc4', accent: '#d6b24a', light: '#ffc35a', metal: '#8d97a8', glow: '#fff0d2', land: ['#5f9a4a', '#6fa852', '#527f42'], hill: '#7c8a5a', tree: '#2f6a36', field: ['#cdb456', '#9fb44e'], sea: ['#163c6e', '#215f9a', '#3f8fc0'], sand: '#d8c690' },
  { roof: '#c4863a', wall: '#ecd3a0', accent: '#5b8c3c', light: '#56d6cc', metal: '#b47c3c', glow: '#f4f8ff', land: ['#d2b072', '#dcbd80', '#c09e62'], hill: '#b08a58', tree: '#4f7a34', field: ['#8aa848', '#b6a34e'], sea: ['#17406a', '#22679a', '#46a2c4'], sand: '#e8d6a0' },
  { roof: '#4c566a', wall: '#e9eef3', accent: '#6c8c4c', light: '#eb9a32', metal: '#5c6068', glow: '#7ce8f2', land: ['#c8d6e0', '#dbe5ec', '#aebfcc'], hill: '#8c98a6', tree: '#2e4e44', field: ['#8c9a6a', '#a8ae84'], sea: ['#102c4c', '#1a4670', '#3a7096'], sand: '#a8a894' },
  { roof: '#2f8c88', wall: '#eef0e8', accent: '#e87c68', light: '#ffd862', metal: '#5aa898', glow: '#5ee2aa', land: ['#7aa056', '#88ad60', '#668c4c'], hill: '#7e8a62', tree: '#356e40', field: ['#a8b458', '#80a852'], sea: ['#0f3a5e', '#18608e', '#38a0b8'], sand: '#e2d4a0' },
  { roof: '#24467a', wall: '#e8dcc2', accent: '#3c8c5c', light: '#62f0ff', metal: '#c8c0da', glow: '#a474ff', land: ['#1a2c48', '#20365a', '#16243c'], hill: '#2a3c5a', tree: '#2c6a52', field: ['#3c8c5c', '#2e7450'], sea: ['#06122a', '#0c2240', '#16365a'], sand: '#4a5a6a' },
]

function toHsl([r, g, b]: Rgb): [number, number, number] {
  const R = r / 255
  const G = g / 255
  const B = b / 255
  const max = Math.max(R, G, B)
  const min = Math.min(R, G, B)
  const l = (max + min) / 2
  if (max === min) {
    return [0, 0, l]
  }
  const d = max - min
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
  const h = max === R ? (G - B) / d + (G < B ? 6 : 0) : max === G ? (B - R) / d + 2 : (R - G) / d + 4
  return [h / 6, s, l]
}

function channel(p: number, q: number, t: number): number {
  const u = t < 0 ? t + 1 : t > 1 ? t - 1 : t
  return u < 1 / 6 ? p + (q - p) * 6 * u : u < 1 / 2 ? q : u < 2 / 3 ? p + (q - p) * (2 / 3 - u) * 6 : p
}

function fromHsl(h: number, s: number, l: number): Rgb {
  if (s === 0) {
    const v = Math.round(l * 255)
    return [v, v, v]
  }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s
  const p = 2 * l - q
  return [Math.round(channel(p, q, h + 1 / 3) * 255), Math.round(channel(p, q, h) * 255), Math.round(channel(p, q, h - 1 / 3) * 255)]
}

function shift(c: Rgb, deg: number, light = 0): Rgb {
  const [h, s, l] = toHsl(c)
  return fromHsl((((h + deg / 360) % 1) + 1) % 1, s, Math.max(0, Math.min(1, l + light)))
}

function mix(a: Rgb, b: Rgb, t: number): Rgb {
  return [Math.round(a[0] + (b[0] - a[0]) * t), Math.round(a[1] + (b[1] - a[1]) * t), Math.round(a[2] + (b[2] - a[2]) * t)]
}

function shade(c: Rgb, k: number): Rgb {
  return [Math.round(c[0] * k), Math.round(c[1] * k), Math.round(c[2] * k)]
}

const ERA_LIGHT: readonly Rgb[] = [hex('#ff9a3c'), hex('#ffb84a'), hex('#eef2ff'), hex('#b8f4ff'), hex('#dcc4ff')]

function dayTable(f: number, hue: number): Rgb[] {
  const ink = INKS[f]
  const t: Rgb[] = new Array<Rgb>(ROLE_COUNT).fill([255, 0, 255])
  const roof = shift(hex(ink.roof), hue)
  const accent = shift(hex(ink.accent), hue)
  const wall = hex(ink.wall)
  const metal = hex(ink.metal)
  const glow = hex(ink.glow)
  const [s0, s1, s2] = ink.sea.map(hex)
  const [l0, l1, l2] = ink.land.map(hex)
  t[ROLE.deep] = s0
  t[ROLE.sea] = s1
  t[ROLE.shallow] = s2
  t[ROLE.foam] = mix(s2, [235, 245, 250], 0.55)
  t[ROLE.water2] = mix(s1, s2, 0.5)
  t[ROLE.sand] = hex(ink.sand)
  t[ROLE.land0] = l0
  t[ROLE.land1] = l1
  t[ROLE.land2] = l2
  t[ROLE.hill] = hex(ink.hill)
  t[ROLE.hillDark] = shade(hex(ink.hill), 0.72)
  t[ROLE.rock] = hex('#7e776e')
  t[ROLE.snow] = hex('#eef4f8')
  t[ROLE.river] = mix(s1, s2, 0.7)
  t[ROLE.fieldA] = hex(ink.field[0])
  t[ROLE.fieldB] = hex(ink.field[1])
  t[ROLE.fieldDry] = hex('#a08a5c')
  t[ROLE.tree] = hex(ink.tree)
  t[ROLE.treeDark] = shade(hex(ink.tree), 0.68)
  t[ROLE.path] = mix(l0, hex('#a8875a'), 0.7)
  t[ROLE.road] = hex('#5c5e66')
  t[ROLE.roadLine] = hex('#9a9ca2')
  t[ROLE.rail] = hex('#3e3a3a')
  t[ROLE.roofL] = shift(roof, 0, 0.1)
  t[ROLE.roof] = roof
  t[ROLE.roofD] = shift(roof, 0, -0.14)
  t[ROLE.wallL] = shift(wall, 0, 0.04)
  t[ROLE.wall] = shade(wall, 0.86)
  t[ROLE.wallD] = shade(wall, 0.64)
  t[ROLE.accent] = accent
  t[ROLE.accentD] = shift(accent, 0, -0.14)
  t[ROLE.metalL] = shift(metal, 0, 0.12)
  t[ROLE.metal] = metal
  t[ROLE.metalD] = shift(metal, 0, -0.16)
  t[ROLE.glassL] = hex('#bfe2f0')
  t[ROLE.glass] = hex('#6fa4c4')
  t[ROLE.glassD] = hex('#3c6284')
  t[ROLE.glow] = glow
  t[ROLE.glowD] = mix(glow, shade(glow, 0.5), 0.6)
  t[ROLE.winDark] = hex('#2c3446')
  t[ROLE.shadow] = shade(l2, 0.55)
  t[ROLE.smoke] = hex('#a8a6a2')
  t[ROLE.smokeD] = hex('#7a7874')
  t[ROLE.fire] = hex('#ff8c32')
  t[ROLE.fireD] = hex('#c4482a')
  t[ROLE.beacon] = hex('#ff5a4a')
  t[ROLE.flame] = hex('#ffd27a')
  t[ROLE.steam] = hex('#dfe6ea')
  t[ROLE.rubble] = hex('#9a9288')
  t[ROLE.rubbleD] = hex('#6a645e')
  t[ROLE.scorch] = hex('#2c2624')
  t[ROLE.ash] = hex('#4c4844')
  t[ROLE.ejecta] = hex('#8e8c88')
  t[ROLE.moss] = hex('#4e7a3a')
  t[ROLE.vine] = hex('#3a6430')
  t[ROLE.dust] = mix(l0, hex('#b8ac94'), 0.6)
  t[ROLE.grave] = hex('#d8d4c8')
  t[ROLE.iceL] = hex('#dff2fa')
  t[ROLE.ice] = hex('#a4d0e4')
  t[ROLE.iceD] = hex('#6a9cba')
  t[ROLE.iceCrack] = hex('#3c6a8c')
  t[ROLE.vent] = hex('#ff8a4a')
  t[ROLE.kelp] = hex('#3c8c5c')
  t[ROLE.kelpD] = hex('#24603e')
  t[ROLE.sky] = hex('#0c1430')
  t[ROLE.skyD] = hex('#05081a')
  t[ROLE.hull] = hex('#6a4a32')
  t[ROLE.sail] = hex('#f0ece0')
  t[ROLE.timber] = hex('#8a6440')
  t[ROLE.timberD] = hex('#5e4430')
  t[ROLE.stone] = hex('#b4aa98')
  t[ROLE.stoneD] = hex('#7e7668')
  t[ROLE.brick] = hex('#9a4c3a')
  t[ROLE.brickD] = hex('#6c3428')
  t[ROLE.concrete] = hex('#a6a8ac')
  t[ROLE.concreteD] = hex('#74767c')
  t[ROLE.garden] = hex('#4c9a50')
  t[ROLE.pad] = hex('#8c8e94')
  t[ROLE.padMark] = hex('#e8e2c8')
  t[ROLE.tether] = hex('#d8dce8')
  t[ROLE.ringLine] = hex('#8c94b4')
  t[ROLE.mud] = hex('#6a5640')
  for (let k = 0; k < 5; k++) {
    t[ROLE.lit0 + k] = t[ROLE.winDark]
  }
  if (f === 4) {
    t[ROLE.winDark] = hex('#14304a')
    t[ROLE.path] = hex('#2a3e5a')
    t[ROLE.road] = hex('#30486a')
  }
  return t
}

/* Night: everything sinks to a dim blue; lights keep their colour. Windows are mid-bright, so the beacon and the launch flare stay the single brightest thing (design 5.3, LB-51). */
const NIGHT_KEEP: readonly number[] = [ROLE.fire, ROLE.fireD, ROLE.beacon, ROLE.flame, ROLE.vent]

function nightTable(f: number, day: readonly Rgb[]): Rgb[] {
  const t = day.map((c) => [Math.round(c[0] * 0.2 + 3), Math.round(c[1] * 0.22 + 5), Math.round(c[2] * 0.32 + 14)] as Rgb)
  for (const r of NIGHT_KEEP) {
    t[r] = day[r]
  }
  t[ROLE.glow] = shade(day[ROLE.glow], 0.78)
  t[ROLE.glowD] = shade(day[ROLE.glowD], 0.5)
  t[ROLE.beacon] = [255, 250, 236]
  const own = hex(INKS[f].light)
  for (let k = 0; k < 5; k++) {
    t[ROLE.lit0 + k] = shade(mix(ERA_LIGHT[k], own, 0.35), 0.86)
  }
  return t
}

export interface StyleTable {
  day: Uint32Array
  night: Uint32Array
}

function abgr(t: readonly Rgb[]): Uint32Array {
  const out = new Uint32Array(256)
  for (let i = 0; i < t.length; i++) {
    out[i] = ((255 << 24) | (t[i][2] << 16) | (t[i][1] << 8) | t[i][0]) >>> 0
  }
  return out
}

const tables = new Map<number, StyleTable>()

/* The resolve tables of a family at a hue shift (rounded to whole degrees), built once and kept. */
export function styleTable(family: number, hue: number): StyleTable {
  const f = Math.max(0, Math.min(FAMILY_COUNT - 1, family))
  const h = Math.round(Math.max(-20, Math.min(20, hue)))
  const key = f * 64 + h + 20
  const hit = tables.get(key)
  if (hit !== undefined) {
    return hit
  }
  const day = dayTable(f, h)
  const made = { day: abgr(day), night: abgr(nightTable(f, day)) }
  tables.set(key, made)
  return made
}

/* Roles to RGBA through one table (day or night), into a byte buffer of width x height x 4. */
export function resolve(pixels: Uint8Array, table: Uint32Array, out: Uint8Array | Uint8ClampedArray): void {
  const view = new Uint32Array(out.buffer, out.byteOffset, pixels.length)
  for (let i = 0; i < pixels.length; i++) {
    view[i] = table[pixels[i]]
  }
}

/* Linear RGB of one role, for tests and the brightness check. */
export function roleRgb(table: Uint32Array, role: number): Rgb {
  const v = table[role]
  return [v & 255, (v >>> 8) & 255, (v >>> 16) & 255]
}
