import type { Screen } from '../base/screen'
import type { Chart, StarNote } from './stars/chart'
import { GRAINS, SIGNS } from './map.constants'
import { paintNote, signsOf } from './paintLights'
import { ringOf, roomFor, type Spot } from './stars/room'
import type { Standing } from './stars/standing'

/* The room a star has on the picture for what she knows of it. */
interface Room {
  laid: number
  note: StarNote
  ring: number
  room: Spot
}

/* How far from a star a neighbour still matters to its signs and its ring. */
const wideOf = (many: number): number => Math.max(GRAINS.r + GRAINS.clear, SIGNS.gap + many * SIGNS.apart + SIGNS.clear)
const HIGH = SIGNS.gap + SIGNS.size + SIGNS.clear

/* What she knows of the stars, beside each of them on the picture. Where there is room for it is found once, and again when the view has moved. */
export class Known {
  private readonly rooms = new Map<number, Room>()

  constructor(private readonly chart: Chart, private readonly standing: Standing) {}

  /* `her`: the cells she herself takes up beside her sun, the first of all; empty on foot. */
  paint(s: Screen, year: number, her: readonly Spot[], a: number): void {
    const { chart, standing } = this
    for (const k of standing.shown) {
      const light = standing.all[k]
      const note = chart.of(light.id)
      if (note !== undefined) {
        const signs = signsOf(note, light.kind)
        const room = k === 0 ? this.find(k, note, signs.length, her) : this.room(k, note, signs.length)
        paintNote(s, standing.x[k], standing.y[k], { ...room, signs, year }, a)
      }
    }
  }

  private room(k: number, note: StarNote, many: number): Room {
    const was = this.rooms.get(note.id)
    if (was !== undefined && was.laid === this.standing.laid && was.note === note) {
      return was
    }
    const room = this.find(k, note, many, [])
    this.rooms.set(note.id, room)
    return room
  }

  private find(k: number, note: StarNote, many: number, her: readonly Spot[]): Room {
    const near = [...this.standing.near(k, wideOf(many), HIGH), ...her]
    return { laid: this.standing.laid, note, ring: ringOf(near), room: roomFor(near, many) }
  }
}
