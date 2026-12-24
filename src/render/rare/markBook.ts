import { MARK_EASE_S } from './rare.constants'

/* What a star wears besides itself (LB-144), each from 0 to 1: a disc its spin throws off, the soot of a carbon giant, the bow of a runaway with the way it goes on screen, and the dust of a struck world. */
export interface StarMarks {
  disc: number
  soot: number
  bow: number
  bowX: number
  bowY: number
  dust: number
  /* How much wider than tall its spin makes it. */
  oblate: number
  /* How fast it goes through the gas about it, in the game's units. */
  speed: number
}

export const NO_MARKS: Readonly<StarMarks> = { disc: 0, soot: 0, bow: 0, bowX: 1, bowY: 0, dust: 0, oblate: 0, speed: 0 }

const PARTS = ['disc', 'soot', 'bow', 'dust'] as const

interface Held {
  shown: StarMarks
  aim: StarMarks
}

const gone = (m: StarMarks): boolean => PARTS.every((part) => m[part] === 0)
const sameParts = (a: StarMarks, b: StarMarks): boolean => PARTS.every((part) => a[part] === b[part])

/* The one owner of the marks the map, the close-up and the cards draw, by the id a star's surface is made from. The page says what each star has now (app/rareReader.ts); what shows moves there over a few seconds of the stars' own clock. */
export class MarkBook {
  private readonly held = new Map<number, Held>()
  private at = Number.NaN
  private aimedAt = Number.NaN
  private fresh = true
  private told = 0

  get size(): number {
    return this.held.size
  }

  /* How often it has been told what there is: the list of rare things reads it after that. */
  get aims(): number {
    return this.told
  }

  of(id: number): Readonly<StarMarks> | undefined {
    return this.held.size === 0 ? undefined : this.held.get(id)?.shown
  }

  /* The first word of a universe shows at once, so a reload shows the same; and so does what is new while the stars' clock stands, which no time would bring in. */
  aim(marks: ReadonlyMap<number, StarMarks>): void {
    const stands = this.at === this.aimedAt
    this.aimedAt = this.at
    this.told++
    for (const [id, one] of this.held) {
      if (!marks.has(id)) {
        this.turn(one, { ...one.aim, disc: 0, soot: 0, bow: 0, dust: 0 }, stands)
        if (stands && gone(one.shown)) {
          this.held.delete(id)
        }
      }
    }
    for (const [id, aim] of marks) {
      const had = this.held.get(id)
      if (had !== undefined) {
        this.turn(had, aim, stands)
      } else {
        this.held.set(id, { aim, shown: this.fresh || stands ? { ...aim } : { ...aim, disc: 0, soot: 0, bow: 0, dust: 0 } })
      }
    }
    this.fresh = false
  }

  private turn(one: Held, aim: StarMarks, atOnce: boolean): void {
    if (atOnce && !sameParts(one.aim, aim)) {
      Object.assign(one.shown, aim)
    }
    one.aim = aim
    one.shown.speed = aim.speed
  }

  /* Once a frame, by the stars' own clock, which a pause holds; `still` for a player who asked for less motion, who sees each change at once. */
  step(time: number, still = false): void {
    const dt = Math.max(0, time - this.at)
    this.at = time
    if (!still && !(dt > 0)) {
      return
    }
    const most = still ? 1 : dt / MARK_EASE_S
    for (const [id, { shown, aim }] of this.held) {
      for (const part of PARTS) {
        shown[part] += Math.max(-most, Math.min(most, aim[part] - shown[part]))
      }
      const turned = Math.min(1, most)
      shown.bowX += (aim.bowX - shown.bowX) * turned
      shown.bowY += (aim.bowY - shown.bowY) * turned
      shown.oblate += (aim.oblate - shown.oblate) * turned
      if (gone(shown) && gone(aim)) {
        this.held.delete(id)
      }
    }
  }

  clear(): void {
    this.held.clear()
    this.fresh = true
    this.told = 0
    this.at = Number.NaN
    this.aimedAt = Number.NaN
  }
}

export const starMarks = new MarkBook()
