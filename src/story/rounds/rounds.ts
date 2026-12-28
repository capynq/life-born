import { clamp, mix, smooth } from '../base/math'
import type { Screen } from '../base/screen'
import type { Flight } from '../flight/flight'
import type { GlobeClient } from '../globes/globeClient'
import { rigPrepsOf } from '../globes/rigPreps'
import type { Body, Box } from '../hints/near/clear'
import type { Finds } from '../hands/finds'
import { Letters } from '../scan/letters'
import { paintShade } from '../scan/paintScan'
import { TELL } from '../scan/space/space.constants'
import { tellOf } from '../scan/space/tells'
import type { World } from '../system/storySystem'
import type { Hope } from '../system/sown'
import { isWorth, lakesOf, toldOf } from './facts'
import { halfOf, paintRounds } from './paintRounds'
import { bodyOf, rimOf, ringed, roomBy, within } from './room'
import { ANSWERS, KEEPS, LOOKS, MOVES, STAND } from './rounds.constants'
import { OPEN, type Told } from './told'

interface Answer {
  world: World
  /* Seconds since it came, and since her light left that world. */
  age: number
  left: number
  /* How far it stands from its place, so as to hide nothing. */
  shift: Place | null
}

interface Place { x: number; y: number }

/* Who lives on the planet in a slot, and what may come of it. */
export interface Peoples {
  hasPeople(slot: number): boolean
  hopeOf(slot: number): Hope | null
  /* The star is near its end. */
  readonly ends: boolean
}

/* What stands beside a world already, in the view of the whole system. */
export type Signed = readonly (World | null)[]

/* How often it is asked who lives where. */
const ASKS = 0.5

/* What he knows of the worlds here, as three rounds: large over the one he looks at, small beside each he has looked at, and open where a look is worth it. */
export class Rounds {
  private last: Answer | null = null
  /* Seconds since the last answer. */
  private since = Infinity
  private due = 0
  private readonly now = new Map<number, Told>()
  private readonly letters = new Letters()
  /* What else speaks in the picture: the hint, his thought, a card; and the ring round what he goes for. */
  keeps: readonly Body[] = []
  ring: { x: number; y: number; r: number } | null = null
  /* The room taken in this picture, and the worlds a sign stands by. */
  private laid: Body[] = []
  private signed: Signed = []
  private t = 0
  /* How far each small one stands from its place, and what part of the way to where it belongs it goes in this step. */
  private readonly offs = new Map<number, Place>()
  private part = 1

  constructor(private readonly flight: Flight, private readonly finds: Pick<Finds, 'scanned'>, private readonly peoples: Peoples, private readonly globes: Pick<GlobeClient, 'placesOn' | 'turnOf'>, private readonly calm: boolean) {}

  private slotOf(w: World): number {
    return this.flight.system.facts.planets[w.planet].slot
  }

  private known(w: World): boolean {
    return this.finds.scanned(this.slotOf(w), w.moon)
  }

  /* All of a world as it is now, looked at or not. */
  private read(w: World): Told {
    return toldOf(w, rigPrepsOf(this.flight.system)[w.id].prep, w.moon < 0 && this.peoples.hasPeople(this.slotOf(w)), lakesOf(this.globes, w.id))
  }

  get ends(): boolean {
    return this.peoples.ends
  }

  /* The water on the map of the planet in a slot, as far as that is there. */
  lakes(slot: number): boolean | null {
    const w = this.flight.system.worlds.find((k) => k.moon < 0 && this.slotOf(k) === slot)
    return w === undefined ? null : lakesOf(this.globes, w.id)
  }

  /* The planets he looked at from which that is to be hoped. */
  hoping(hope: Hope): World[] {
    return this.flight.system.worlds.filter((w) => isWorth(w) && this.known(w) && this.peoples.hopeOf(this.slotOf(w)) === hope)
  }

  /* What he knows of it. */
  told(w: World): Told {
    return this.known(w) ? (this.now.get(w.id) ?? OPEN) : OPEN
  }

  /* The last answer for as long as it is new, for the picture of his wish. */
  get shown(): Told {
    return this.last !== null || this.since < KEEPS ? this.answer : OPEN
  }

  private answer: Told = OPEN

  /* `on`: the world her light has read, while it lies on it; `holds`: something else is told of it first. */
  step(dt: number, on: World | null, holds = false): void {
    this.t += dt
    this.part = Math.min(1, dt * MOVES.eager)
    this.due -= dt
    if (this.due <= 0 || (on !== null && !this.now.has(on.id))) {
      this.due = ASKS
      this.flight.system.worlds.filter((w) => this.known(w)).forEach((w) => this.now.set(w.id, this.read(w)))
    }
    this.since += dt
    if (on !== null && this.last?.world !== on) {
      this.last = { world: on, age: 0, left: 0, shift: null }
    }
    const { last } = this
    if (last === null) {
      return
    }
    last.left = on === null ? last.left + dt : 0
    last.age += on !== null && holds ? 0 : dt
    this.shifts(last)
    if (last.age > 0) {
      this.answer = this.told(last.world)
      this.since = 0
    }
    if (last.left > ANSWERS.stays + ANSWERS.goes) {
      this.last = null
    }
  }

  /* The room over its disc, with that for the word. */
  private over(w: World, told: Told, size: number): Box {
    const { lens } = this.flight
    const half = halfOf(told, size)
    const lift = size === 0 && this.signed.includes(w) ? STAND.sign * lens.all : 0
    const h = half.h * 2 + size * STAND.word
    return { x: lens.wx(w) - half.w, y: lens.wy(w) - lens.wr(w) - STAND.clear - h - lift, w: half.w * 2, h }
  }

  /* What none of them may hide. */
  private get taken(): Body[] {
    const { flight: { lens }, keeps, ring } = this
    const { her } = STAND
    return [...rimOf(lens), { x: lens.px, y: lens.py + her, half: her, high: her * 2 }, ...keeps, ...(ring === null ? [] : ringed(ring))]
  }

  /* The answer goes softly to where it hides nothing. */
  private shifts(last: Answer): void {
    const { lens } = this.flight
    const own = within(lens, this.over(last.world, this.told(last.world), 1))
    const to = roomBy(lens, own, this.taken) ?? own
    last.shift = this.eased(last.shift, { x: to.x - own.x, y: to.y - own.y })
  }

  private eased(was: Place | null | undefined, to: Place): Place {
    return was ? { x: mix(was.x, to.x, this.part), y: mix(was.y, to.y, this.part) } : to
  }

  /* Where a small one belongs: by its world, and on the disc only where there is nothing else. */
  private free(w: World, own: Box): Box | null {
    const { flight: { lens }, laid } = this
    const r = lens.wr(w)
    const disc = { x: lens.wx(w), y: lens.wy(w) + r, half: r * MOVES.disc, high: 2 * r }
    return roomBy(lens, own, [...laid, disc], MOVES.small) ?? roomBy(lens, own, laid, MOVES.small)
  }

  /* The small ones beside the worlds in the picture. `aim`: the world that is ringed. */
  beside(s: Screen, aim: World | null, signed: Signed): void {
    const { lens, system } = this.flight
    this.laid = this.taken
    this.signed = signed
    const all = system.worlds.filter((w) => w !== this.last?.world && lens.has(w) && (w === aim || this.known(w) || (lens.all > 0 && isWorth(w))))
    for (const w of all.sort((a, b) => Number(b === aim) - Number(a === aim))) {
      this.small(s, w)
    }
  }

  private small(s: Screen, w: World): void {
    const { lens, camera } = this.flight
    const told = this.told(w)
    const wide = 1 - smooth(STAND.wide[0], STAND.wide[1], lens.wr(w) / lens.h)
    /* A moon is too small for them among all the others. */
    const part = w.moon < 0 ? 1 : (1 - lens.all) * smooth(3, 6, lens.wr(w))
    const a = STAND.dim * wide * part * smooth(0.25, 0.9, camera.far) * (told.water === null ? LOOKS.waits : 1)
    if (a < 0.03 || (told.water === null && !isWorth(w))) {
      return
    }
    const own = this.over(w, told, 0)
    const free = this.free(w, own)
    if (free === null) {
      this.offs.delete(w.id)
      return
    }
    const off = this.eased(this.offs.get(w.id), { x: free.x - own.x, y: free.y - own.y })
    this.offs.set(w.id, off)
    this.laid.push(bodyOf({ x: free.x - 1, y: free.y - 1, w: free.w + 2, h: free.h + 2 }))
    paintRounds(s, told, { x: own.x + off.x + own.w / 2, y: own.y + off.y + own.h / 2, size: 0, a, t: this.calm ? null : this.t })
  }

  /* The answer to the look, which grows small and goes to its world once she looks away. */
  paint(s: Screen): void {
    const { last, flight: { lens, camera } } = this
    if (last === null || last.age === 0) {
      return
    }
    const { world: w, age, left, shift } = last
    const told = this.told(w)
    const size = (1 - smooth(ANSWERS.stays, ANSWERS.stays + ANSWERS.goes, left)) * (1 - lens.all)
    const near = within(lens, this.over(w, told, 1))
    const own = this.over(w, told, 0)
    const far = size < 1 ? (this.free(w, own) ?? within(lens, own)) : own
    const { x, y } = shift ?? { x: 0, y: 0 }
    const at = { x: mix(far.x + far.w / 2, near.x + near.w / 2 + x, size), y: mix(far.y + far.h / 2, near.y + y + STAND.word + halfOf(told, 1).h, size) }
    const a = mix(w.moon < 0 ? STAND.dim : 0, 1, size) * smooth(0.25, 0.9, camera.far)
    paintRounds(s, told, { ...at, size, a, age: this.calm ? undefined : age })
    this.word(s, w, at, told, a * size * clamp(age / ANSWERS.comes))
  }

  private word(s: Screen, w: World, { x, y }: Place, told: Told, a: number): void {
    const tell = tellOf(w, rigPrepsOf(this.flight.system)[w.id].prep)
    const { word, c } = told.water === true && tell === TELL.rock ? TELL.water : tell
    const wide = this.letters.wide(word)
    if (a < 0.05 || wide === 0) {
      return
    }
    const top = y - halfOf(told, 1).h - STAND.word
    paintShade(s, x, top + 5, wide / 2 + 6, a)
    this.letters.paint(s, word, Math.round(x - wide / 2), Math.round(top), [mix(c[0], 255, 0.45), mix(c[1], 255, 0.45), mix(c[2], 255, 0.45)], a)
  }
}
