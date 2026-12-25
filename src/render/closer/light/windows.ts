import { M } from '../mats.constants'
import { ERA } from '../../../systems/world/config'
import { STATUS } from '../layers'
import type { Field } from '../land/field'
import { isGreat, outlived } from '../ruin/decay'
import type { Site } from '../town/stand'
import { QUARTER } from '../plan/streets.constants'
import type { Picture } from './picture'

/* The part of a quarter's windows that is ever lit of an evening: few, so the streets are what shines. */
const SHARE: Readonly<Record<number, number>> = { [QUARTER.old]: 0.2, [QUARTER.blocks]: 0.14, [QUARTER.towers]: 0.32, [QUARTER.works]: 0.04, [QUARTER.harbour]: 0.08, [QUARTER.villas]: 0.24 }
const GREAT_SHARE = 0.34

/* A window's turn: 0 the first to be lit of an evening, 65534 the last, NEVER one that stays dark. The bit above says its light is cool. */
export const NEVER = 65535
export const COOL = 1 << 16

/* Gives every window its turn. A town lights up window by window as `lamps` passes their turns, and goes dark the same way late at night. */
export function lightRooms(site: Site, f: Field, p: Picture, from = 0): void {
  const { plan, town } = site
  for (let k = from; k < p.paneCount; k++) {
    const who = f.owner[p.cell[p.panes[k]]] - 1
    const lot = who >= 0 && who < plan.lots.length ? plan.lots[who] : null
    const share = lot !== null ? SHARE[lot.quarter] : isGreat(who + 1) ? GREAT_SHARE : 0.24
    const dark = town.peopled === 0 || (lot !== null && town.status[who] !== STATUS.built) || (isGreat(who + 1) && outlived(town))
    const room = p.rooms[k]
    const turn = (room >>> 8) / 16777216 / share
    const late = lot !== null ? town.eras[who] >= ERA.space : town.era >= ERA.space
    p.rooms[k] = (turn >= 1 || dark ? NEVER : Math.floor(turn * 65534)) | (late && (room & 7) < 3 ? COOL : 0)
  }
}

/* The material of a lit window. */
export const lampOf = (room: number): number => ((room & COOL) !== 0 ? M.litCool : M.lit)
