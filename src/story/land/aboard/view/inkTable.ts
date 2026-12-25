import { M, SHINES } from '../../../../render/closer/mats.constants'
import type { Sun } from '../../../../render/closer/light/sun'
import { AIR, SNOW } from '../aboard.constants'

/* What a cell can be: as the land is without life, with the first life on it, as living land, under snow; and in each of the four kinds of air. */
export const LOOK = { bare: 0, film: 1, own: 2, snow: 3 } as const
export const LEVEL_BITS = 5
/* The table of one look in one air: seven bits of material, one for a crease, five of light. */
export const SHEET_BITS = 8 + LEVEL_BITS
export const AIRS = AIR.sun.length

const LOOKS = 4
const LEVELS = 29
/* The light on one side of a crease and on the other, at each level, for one kind of air. */
const SIDES = 2 << LEVEL_BITS
const CREASE = { sky: 0.74, sun: 0.86 }
const WALL = 0.8
/* No snow lies on what stands upright. */
const SHEER: ReadonlySet<number> = new Set([M.timber, M.timberDark, M.wattle, M.plasterA, M.plasterB, M.plasterC, M.stoneA, M.stoneB, M.stoneDark, M.brickA, M.brickB, M.adobeA, M.adobeB, M.pane, M.door, M.dark, M.peopleA, M.peopleB, M.peopleC])
const ALWAYS = [M.shallow, M.wetSand]

export type Stuffs = readonly [bare: Uint8Array, film: Uint8Array, own: Uint8Array]

const white = (stuff: Uint8Array, at: number): number => stuff[at] + (SNOW.white[at % 3] - stuff[at]) * SNOW.share

/* The light of this moment on everything there is, mixed anew as it goes on: half the looks in one frame, half in the next. */
export class InkTable {
  readonly inks = new Uint32Array((LOOKS * AIRS) << SHEET_BITS)
  /* How bright each channel is at an air, a crease and a level, and what the air lays over it. */
  private readonly light = new Float32Array(AIRS * SIDES * 3)
  private readonly over = new Float32Array(AIRS * 3)
  private turn = -1
  /* The snow has its colours: it is laid at once when it begins to fall, and then with its half. */
  private white = false

  mix(stuffs: Stuffs, mats: readonly number[], sun: Sun, snow: boolean): void {
    this.shine(sun)
    for (let look = 0; look < LOOKS; look++) {
      const due = this.turn < 0 || (look & 1) === this.turn
      if (look === LOOK.snow ? snow && (due || !this.white) : due) {
        const stuff = stuffs[Math.min(look, LOOK.own)]
        for (const m of [...ALWAYS, ...mats]) {
          this.lay(stuff, look, m)
        }
      }
    }
    this.white = snow
    this.turn = this.turn === 0 ? 1 : 0
  }

  private shine({ sky, beam }: Sun): void {
    for (let air = 0; air < AIRS; air++) {
      const pale = air === AIRS - 1 ? AIR.white : 0
      for (let c = 0; c < 3; c++) {
        this.over[air * 3 + c] = AIR.pale[c] * (sky[c] + beam[c] * 0.7) * pale
        for (let side = 0; side < SIDES; side++) {
          const crease = side >> LEVEL_BITS
          const step = (side & 31) / 4
          const lit = (step < 1 ? WALL + (1 - WALL) * step : 1) * (crease === 1 ? CREASE.sky : 1)
          const rays = step < 1 ? 0 : ((step - 1) / 6) * (crease === 1 ? CREASE.sun : 1) * AIR.sun[air]
          this.light[(air * SIDES + side) * 3 + c] = (sky[c] * lit + beam[c] * rays) * (1 - pale)
        }
      }
    }
  }

  private lay(stuff: Uint8Array, look: number, m: number): void {
    const { inks, light, over } = this
    const at = m * 3
    const snowy = look === LOOK.snow && !SHEER.has(m)
    const r = snowy ? white(stuff, at) : stuff[at]
    const g = snowy ? white(stuff, at + 1) : stuff[at + 1]
    const b = snowy ? white(stuff, at + 2) : stuff[at + 2]
    const shines = SHINES.has(m)
    for (let air = 0; air < AIRS; air++) {
      const to = (((look * AIRS + air) << SHEET_BITS) | (m << (LEVEL_BITS + 1))) >>> 0
      for (let side = 0; side < SIDES; side++) {
        if ((side & 31) >= LEVELS) {
          continue
        }
        const k = (air * SIDES + side) * 3
        const R = Math.min(255, shines ? r : r * light[k] + over[air * 3])
        const G = Math.min(255, shines ? g : g * light[k + 1] + over[air * 3 + 1])
        const B = Math.min(255, shines ? b : b * light[k + 2] + over[air * 3 + 2])
        inks[to | side] = 0xff000000 | (B << 16) | (G << 8) | R
      }
    }
  }
}
