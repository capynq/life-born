import { clamp } from '../../base/math'
import type { Screen } from '../../base/screen'
import type { Input } from '../../flight/input'
import { seenAt } from '../../hands/bench'
import { ring } from '../../hints/film/cast'
import { apart } from '../../village/lay/lie'
import { nearestOf } from '../../land/footing'
import type { Cell } from '../../land/here'
import type { LandScene, Phase } from '../../land/landScene'
import type { Lore } from '../../lore/lore'
import { answerOf, helpsOf, nextOf, wantsOf, type Asked } from '../answer/answers'
import { ANSWER, ASK } from '../answer/answer.constants'
import type { Guide } from '../answer/guide'
import { Resting } from '../answer/resting'
import { GROUND_CARD } from './card.constants'
import { Card } from './card'

const TELLS: ReadonlySet<Phase> = new Set(['foot', 'low', 'set', 'aboard'])

/* On a ground she tells of herself where she is pointed at: a hurt part of its hurt, she herself of what she lacks. What helps and lies near is lit. */
export class GroundCard {
  readonly card: Card
  asked: Asked | null = null
  /* Asked by the keys, and for how much longer. */
  private byKey = false
  private left = 0
  private rests = 0
  private readonly resting = new Resting()
  /* What helps, and which gauge it was looked for. */
  private lit: Cell[] = []
  private litFor: Asked['of'] = 'clock'
  private due = 0
  private t = 0
  private at = { x: 0, y: 0 }

  constructor(private readonly land: LandScene, private readonly input: Input, private readonly lore: Lore, guide: Guide, calm: boolean) {
    this.card = new Card(land.ports.needs, guide, calm, true)
  }

  /* He has his hands free, and stands before her. */
  private get free(): boolean {
    const { phase, works: { hands }, glass } = this.land
    return phase === 'foot' && hands.held.item === null && !hands.busy && !this.input.held && !hands.spots.seams.some((k) => k.left > 0) && glass.scan.up.x < 0.1
  }

  /* Her key tells of her wherever he is, unless his hands are at work. */
  private get tells(): boolean {
    const { phase, works: { hands }, board, glass } = this.land
    return TELLS.has(phase) && !hands.busy && !board.sleep.held && board.dream.share <= 0 && glass.scan.up.x < 0.1
  }

  /* What the pointer is on. */
  private get pointed(): Asked | null {
    const { input, land: { here, ship, works, ports: { needs } } } = this
    if (!input.seen || !input.byMouse) {
      return null
    }
    const { spots } = works.hands
    const part = spots.wanting.find((k) => {
      const at = spots.at(k)
      return Math.hypot(here.x(at.x) - input.mx, here.flat(at.y) - input.my) < GROUND_CARD.near
    })
    if (part !== undefined) {
      return { of: 'hull', part }
    }
    return !ship.isAt(here, input.mx, input.my) ? null : { of: wantsOf(needs, 'air') ? 'air' : wantsOf(needs, 'fuel') ? 'fuel' : 'hull', part: null }
  }

  step(dt: number): void {
    const { input, land: { ports: { needs } } } = this
    this.t += dt
    this.left -= dt
    this.due -= dt
    const took = input.took(ASK) && this.tells
    if (took) {
      this.resting.hold(input)
    }
    const on = this.resting.rests(input) || !this.free ? null : this.pointed
    this.rests = on === null ? 0 : this.rests + dt
    if (took) {
      this.asked = nextOf(needs, this.byKey ? this.asked : null, this.land.works.hands.held.item?.kind ?? null)
      this.byKey = true
      this.left = ANSWER.asked
    } else if (this.rests >= GROUND_CARD.rests) {
      this.byKey = false
      this.asked = on
    } else if (!this.byKey || this.left <= 0 || !this.tells) {
      this.byKey = false
      this.asked = null
    }
    const { asked } = this
    this.card.step(dt, asked === null ? null : answerOf(needs, this.lore, asked.of, asked.part))
    if (asked !== null) {
      this.at = this.placeOf(asked)
      this.light(asked)
    } else if (this.card.of === null) {
      this.dark()
    }
  }

  /* Nothing is asked and nothing told: another scene is before him. */
  rest(): void {
    this.asked = null
    this.byKey = false
    this.card.rest()
    this.dark()
  }

  /* Nothing is lit, and the next to be asked about is looked for at once. */
  private dark(): void {
    this.lit = []
    this.litFor = 'clock'
  }

  /* Over her, its point on the part it is about. */
  private placeOf({ part }: Asked): { x: number; y: number } {
    const { here, ship, works } = this.land
    const y = here.y(ship.row, ship.col) - GROUND_CARD.over
    if (part === null) {
      return { x: here.x(ship.col), y }
    }
    const at = works.hands.spots.at(part)
    return { x: here.x(at.x), y }
  }

  /* What he knows to help and could fetch now. */
  private light({ of }: Asked): void {
    if (of !== this.litFor) {
      this.litFor = of
      this.lit = []
      this.due = 0
    }
    if (this.due > 0 || of === 'clock') {
      return
    }
    this.due = GROUND_CARD.looks
    const { works: { bench }, afoot: { pilot }, here } = this.land
    const helps = helpsOf(this.lore, of)
    const kinds = new Set<string>([...(helps.includes('plate') ? ['iron'] : []), ...(helps.includes('leaf') ? ['green'] : []), ...(helps.includes('drop') ? ['water'] : [])])
    this.lit = bench.yard.things.filter((k) => kinds.has(k.kind) && k.air === null && apart(k, pilot) < GROUND_CARD.lit).map((k) => ({ col: k.col, row: k.row }))
    const wet = kinds.has('green') || kinds.has('water') ? nearestOf(pilot, GROUND_CARD.lit, (c) => kinds.has(bench.water(c) ?? '')) : null
    if (wet !== null) {
      this.lit.push(wet)
    }
    this.lit = this.lit.filter((k) => here.x(k.col) > 0 && here.x(k.col) < this.land.w)
  }

  paint(s: Screen): void {
    const { card, at, land: { here, near } } = this
    const a = clamp(card.open)
    if (a < 0.03) {
      return
    }
    for (const k of this.lit) {
      ring({ s, t: this.t }, near.across(here.x(k.col)), near.down(here.flat(seenAt(here, k))), GROUND_CARD.ring * near.z)
    }
    card.paint(s, { x: near.across(at.x), y: Math.max(0, near.down(at.y)) })
  }
}
