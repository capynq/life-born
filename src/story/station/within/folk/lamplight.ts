import type { RoomName } from '../rooms.constants'
import type { Dweller } from './dweller'
import type { Dwellers } from './dwellers'
import { LAMPS, LIT_AT } from './folk.constants'

type Room = keyof typeof LIT_AT
const ROOMS = Object.keys(LIT_AT) as Room[]

/* What becomes of a lamp he puts out: those in there look up at it, and after a while the nearest of them goes and lights it again. */
export class Lamplight {
  private readonly dark: Record<Room, number> = { living: 0, bridge: 0 }
  private readonly sent: Record<Room, Dweller | null> = { living: null, bridge: null }

  /* `out`: the rooms without light. The one that is lit now, if there is. */
  step(dt: number, folk: Dwellers, out: readonly string[]): RoomName | null {
    let lit: RoomName | null = null
    for (const room of ROOMS) {
      const one = this.sent[room]
      if (!out.includes(room)) {
        this.dark[room] = 0
        this.sent[room] = null
        /* Another one was quicker. */
        if (one !== null && one.at === LIT_AT[room] && !one.there) {
          folk.frees(one)
        }
        continue
      }
      if (this.dark[room] === 0) {
        folk.looksUp(room)
      }
      this.dark[room] += dt
      if (one === null || one.at !== LIT_AT[room]) {
        this.sent[room] = this.dark[room] > LAMPS.waitS ? folk.sendsTo(LIT_AT[room]) : null
      } else if (one.there && one.t > LAMPS.handS) {
        lit = room
      }
    }
    return lit
  }
}
