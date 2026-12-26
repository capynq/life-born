import { M } from '../../render/closer/mats.constants'
import { bakeGround } from '../land/ground/bakeGround'
import type { Ground } from '../land/ground/ground'
import { MIDDLE } from '../land/ground/ground.constants'
import { Lands } from '../land/lands'
import { MAP } from '../land/spot'

/* How many grounds are looked at, how far one lies from the next, and how many places of sixty are white where there is snow. */
const LOOKS = { most: 24, apart: 431, white: 35 } as const
const CELLS = MAP.cols * MAP.rows
const ICES: ReadonlySet<number> = new Set([M.snow, M.snowDark, M.seaIce])

const isIcy = (g: Ground): boolean => {
  const about = Array.from({ length: 60 }, (_, k) => g.tones[Math.round(MIDDLE.row + (k % 6) * 10 - 25) * g.w + Math.round(MIDDLE.col + Math.floor(k / 6) * 14 - 63)] >> 6)
  return about.filter((m) => ICES.has(m)).length > LOOKS.white
}

/* `&river` in the address: she comes down where a lake lies behind a stone, with `&river=ice` where there is snow; if none is found, where she was sent. */
export function seekRivers(what: string): void {
  const { open } = Lands.prototype
  const fits = what === 'ice' ? isIcy : (g: Ground) => g.lake !== undefined
  Lands.prototype.open = function (fall, cell, how, news) {
    for (let k = 0; k < LOOKS.most; k++) {
      const at = ((what === 'ice' ? CELLS - 1 : cell) + k * LOOKS.apart) % CELLS
      if (fits(bakeGround({ ...fall, cell: at, find: true, people: news.people, ship: MIDDLE }))) {
        return open.call(this, fall, at, { ...how, home: null, marks: false }, news)
      }
    }
    open.call(this, fall, cell, how, news)
  }
}
