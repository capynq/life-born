import type { Screen } from '../base/screen'
import type { Chart, Marks, StarNote } from './stars/chart'
import { GRAINS, SIGNS, TOLD } from './map.constants'
import { paintNote, signsOf, signX } from './paintLights'
import { ringOf, roomFor, type Spot } from './stars/room'
import type { Standing } from './stars/standing'
import { Taken } from './stars/taken'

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
  private readonly taken = new Taken()
  /* The signs as they were painted last. */
  private laid: { what: keyof Marks; x: number; y: number }[] = []

  constructor(private readonly chart: Chart, private readonly standing: Standing) {}

  /* `her`: the cells she herself takes up beside her sun, the first of all; empty on foot. A star whose signs would lie over those of one nearer to her is a star and no more. */
  paint(s: Screen, year: number, her: readonly Spot[], a: number): void {
    const { chart, standing, taken } = this
    taken.clear()
    this.laid = []
    for (const k of standing.shown) {
      const light = standing.all[k]
      const note = chart.of(light.id)
      if (note !== undefined) {
        const signs = signsOf(note, light.kind)
        const room = k === 0 ? this.find(k, note, signs.length, her) : this.room(k, note, signs.length)
        const [x, y] = [standing.x[k], standing.y[k]]
        const round = taken.take(x, y, room.ring * 2, room.ring * 2)
        const told = signs.length > 0 && round && taken.take(x + room.room.x, y + room.room.y, signs.length * SIGNS.apart, SIGNS.size)
        if (told) {
          signs.forEach((what, n) => this.laid.push({ what, x: signX(x + room.room.x, n, signs.length), y: y + room.room.y }))
        }
        paintNote(s, x, y, { ...room, round, signs: told ? signs : [], year }, a)
      }
    }
  }

  /* The sign at a place of the picture. */
  signAt(mx: number, my: number): { what: keyof Marks; x: number; y: number } | null {
    return this.laid.find(({ x, y }) => Math.abs(mx - x) <= SIGNS.apart / 2 && Math.abs(my - y) <= SIGNS.apart / 2) ?? null
  }

  /* Whether signs stand where a word over that star would be. */
  over({ x, y }: Spot): boolean {
    return this.laid.some((k) => k.y < y && y - k.y < TOLD.over + SIGNS.size && Math.abs(k.x - x) < TOLD.over + SIGNS.size)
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
