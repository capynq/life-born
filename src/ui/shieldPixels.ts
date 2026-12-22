import { CIV_INK_HEX, ENDED_HEX, edgeInk, fillInk, INK_BASE, routeInk, washInk } from '../render/civInk'
import { EMBLEM_LARGE, EMBLEM_SMALL } from './civIcons'
import { mixHex } from './mixHex'
import { NOD_CHARGES } from './nodCharges.constants'
import type { NodKey } from './nodText'
import { CHARGES, type Charge, type ChargeArt, type HomeKind } from './shieldCharges.constants'
import { BANNER_CUT, BAR, CHARGE_AT, CRACK, FORMS, GEM, VOID_HEX, type ShieldForm } from './shieldShape.constants'

/* A people's shield as pixels (LB-134, approved sheet ui/sheet-shields.png): the outline says what kind of world it comes from, the cloth is laid in the texture of its map region (civHues PATTERNS), and its charge stands on it in the light ink of its hue. Its story shows too: a gold gem at the foot among the stars, a torn banner under a white bar for a people that broke away, grey, cracked and plain for one that is gone. A pure function of the look, so one people is one picture everywhere. */
export interface ShieldLook {
  /* The kind of world the people was born on (a people that broke away has none, and flies a banner). */
  home: HomeKind
  charge: Charge | NodKey
  /* The civ's hue index on the map (civHues), or -1 while it has none. */
  hue: number
  pattern: number
  /* It has lived among the stars. */
  stars: boolean
  brokeAway: boolean
  gone: boolean
}

interface Inks {
  fill: string
  wash: string
  edge: string
  route: string
}

const BLACK = '#000000'
const GREYS: Inks = { fill: mixHex(ENDED_HEX, BLACK, 0.4), wash: mixHex(ENDED_HEX, BLACK, 0.8), edge: ENDED_HEX, route: mixHex(ENDED_HEX, BLACK, 0.22) }

function inksOf(look: ShieldLook): Inks {
  if (look.gone || look.hue < 0) {
    return GREYS
  }
  const hex = (ink: number): string => CIV_INK_HEX[ink - INK_BASE]
  return { fill: hex(fillInk(look.hue)), wash: hex(washInk(look.hue)), edge: hex(edgeInk(look.hue)), route: hex(routeInk(look.hue)) }
}

/* Whether a cell of the cloth takes the mid tone: plain, rows, columns or dots. */
function textured(pattern: number, x: number, y: number): boolean {
  return pattern === 1 ? y % 2 === 1 : pattern === 2 ? x % 2 === 1 : pattern === 3 ? x % 2 === 1 && y % 2 === 1 : false
}

const ART: Readonly<Record<Charge | NodKey, ChargeArt>> = { ...CHARGES, ...NOD_CHARGES }
const chargeRows = new Map<string, readonly string[]>()

/* A charge's rows at full width: a half row gets its mirror image. */
export function chargeRowsOf(charge: Charge | NodKey, large: boolean): readonly string[] {
  const key = `${charge}:${large ? 1 : 0}`
  let rows = chargeRows.get(key)
  if (rows === undefined) {
    const drawn = (large ? ART[charge].large : ART[charge].small).split(' ')
    rows = large && drawn[0].length === 5 ? drawn.map((row) => row + [...row].reverse().join('')) : drawn
    chargeRows.set(key, rows)
  }
  return rows
}

export const formOf = (look: Pick<ShieldLook, 'home' | 'brokeAway'>): ShieldForm => (look.brokeAway ? 'banner' : look.home)

export type InShield = (x: number, y: number) => boolean

/* Whether a pixel lies on the shield: inside its outline and, unless `whole`, off a banner's tear. */
export function outlineOf(form: ShieldForm, large: boolean, whole = false): InShield {
  const [w, h] = large ? EMBLEM_LARGE : EMBLEM_SMALL
  const size = large ? 'large' : 'small'
  const half = FORMS[form][size]
  const cut = BANNER_CUT[size]
  return (x, y) => {
    if (x < 0 || x >= w || y < 0 || y >= h) {
      return false
    }
    const off = Math.abs(x + 0.5 - w / 2)
    return off < half[y] && !(form === 'banner' && !whole && off < cut[y])
  }
}

/* Whether a pixel of the shield is its rim: a pixel outside lies above, below or beside it. The small banner is hemmed as if whole, since its charge stands right on the tear. */
export function rimOf(form: ShieldForm, large: boolean): InShield {
  const inside = outlineOf(form, large, !large)
  return (x, y) => !inside(x - 1, y) || !inside(x + 1, y) || !inside(x, y - 1) || !inside(x, y + 1)
}

/* The shield's colours, row by row at its emblem size; undefined is clear. */
export function shieldPixels(look: ShieldLook, large: boolean): (string | undefined)[] {
  const [w, h] = large ? EMBLEM_LARGE : EMBLEM_SMALL
  const size = large ? 'large' : 'small'
  const inks = inksOf(look)
  const form = formOf(look)
  const inside = outlineOf(form, large)
  const onRim = rimOf(form, large)
  const banner = form === 'banner'
  const cloth = mixHex(inks.wash, inks.fill, 0.5)
  const dark = mixHex(inks.wash, VOID_HEX, 0.6)
  const shade = mixHex(inks.fill, inks.edge, 0.35)
  const out = new Array<string | undefined>(w * h).fill(undefined)
  const put = (x: number, y: number, hex: string): void => {
    out[y * w + x] = hex
  }
  const cell = large ? 1 : 0
  const at = CHARGE_AT[size]
  const top = banner ? at.banner : at.shield
  const rows = chargeRowsOf(look.charge, large)
  const chargeAt = (x: number, y: number): string => rows[y - top]?.[x - at.x] ?? '.'
  const besideCharge = (x: number, y: number): boolean => chargeAt(x - 1, y) !== '.' || chargeAt(x + 1, y) !== '.' || chargeAt(x, y - 1) !== '.' || chargeAt(x, y + 1) !== '.'
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!inside(x, y)) {
        continue
      }
      if (onRim(x, y)) {
        put(x, y, large && (!inside(x, y - 1) || !inside(x - 1, y)) ? inks.route : inks.fill)
        continue
      }
      const mark = chargeAt(x, y)
      const ground = large && besideCharge(x, y) ? dark : textured(look.pattern, x >> cell, y >> cell) ? cloth : inks.wash
      put(x, y, mark === '#' ? inks.edge : mark === '+' ? shade : mark === 'o' ? dark : ground)
    }
  }
  if (banner) {
    BAR[size].forEach((hex, k) => {
      for (let x = 1; x < w - 1; x++) {
        put(x, k + 1, look.gone ? inks.edge : hex)
      }
    })
  } else if (look.stars) {
    for (const [x, y, hex] of GEM[size]) {
      put(x, y, look.gone ? inks.edge : hex)
    }
  }
  if (look.gone) {
    for (const [x, y] of CRACK[size]) {
      put(x, y, VOID_HEX)
    }
  }
  return out
}
