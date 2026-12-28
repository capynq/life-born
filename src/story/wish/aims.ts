import type { Screen } from '../base/screen'
import { GROWTHS } from '../grow/grow.constants'
import type { Load } from '../hands/things/load'
import type { Lack } from '../hands/yard/trodden'
import type { Act, Waits } from '../hints/cue'
import type { GroundCues } from '../hints/groundCues'
import { GROUND_CUE } from '../hints/hints.constants'
import { nearestThing } from '../hints/near/about'
import type { Body } from '../hints/near/clear'
import { kindOf } from '../land/ground/groundWorld'
import { isBall } from '../hands/things/load'
import type { Cell } from '../land/here'
import { himAt } from '../station/reach/lies'
import { Edge } from './edge'
import { aimOf, isBerth, liesOf, type Lies } from './where/goal'
import { fliesOn, isDark, knownOf, worldKey, YARD, type About } from './known'
import { mendsFirst } from './firstMending'
import { Gesture } from './gesture'
import { Ready } from './thought/ready'
import { inSpace, onGround } from './where/calls'
import { AtHand } from './where/hand'
import { Search } from './where/search'
import { Spells } from './spells'
import { Wishing, type Moment } from './wish'
import { BARE, LOOKS, SPELLS } from './wish.constants'
import { leadsTo, type WishId } from './wishes'
import { isGarb } from '../suit/suit.constants'
import type { TellingPorts, Where } from '../play/telling'

const LACKS: Partial<Record<WishId, Lack>> = { mend: 'iron', air: 'water', sow: 'water' }

/* What may lie on a ground for him, and the thing it is; and which of them a wish is for. */
const LYING = { eye: GROWTHS.eye.piece, jump: GROWTHS.jump.piece, mask: 'mask', cloak: 'cloak' } as const satisfies Record<string, Load>
type Lying = keyof typeof LYING
const ALL = Object.keys(LYING) as Lying[]
const FOR: Partial<Record<WishId, Lying>> = { leap: 'jump', mask: 'mask', cloak: 'cloak' }

/* What he goes for, in the flight and on a ground: his thought and its sign, and where it is, by the one ring in space or a mark at the edge of the picture he walks in. */
export class Aims {
  private readonly wish: Wishing
  private readonly edge: Edge
  private readonly ready = new Ready()
  private readonly search: Search
  private readonly spells = new Spells()
  private readonly hand = new AtHand()
  private readonly gesture: Gesture
  /* Seconds this ground has had nothing for his wish. */
  private bare = 0
  /* Seconds since iron and water were in his sight on the ground he is on, that ground, and the pieces he saw lie there. */
  private readonly since: Record<Lack, number> = { iron: Infinity, water: Infinity }
  private spot: string | null = null
  private readonly pieces = new Map<Lying, Cell>()
  private due = 0
  /* The size of the picture it was painted on last. */
  private p: { w: number; h: number } | null = null

  constructor(private readonly at: Where, private readonly ports: TellingPorts, private readonly ground: Pick<GroundCues, 'shore' | 'irons'>) {
    this.edge = new Edge(at.land.here)
    this.search = new Search(ports)
    this.gesture = new Gesture(at.land)
    this.wish = new Wishing(ports.finds.lore, () => knownOf(this.about), ports.calm, () => at.land.works.hands.gear.habit.byKeys)
  }

  private get about(): About {
    const { at: { land, down }, ports: { scene, finds, post, leaps }, search, spells, hand, since } = this
    return { land, down, scene, finds, post, leaps, search, spells, hand, lies: (garb) => this.pieces.has(garb), sight: { iron: down && since.iron < BARE, water: down && since.water < BARE } }
  }

  /* His thought stands before him; or it comes in the next quiet moment. */
  get thinks(): boolean {
    return this.wish.thinking
  }

  get stands(): Body | null {
    return this.wish.stands
  }

  get waits(): Waits {
    return this.wish.presses ? 'now' : this.wish.speaks
  }

  get overdue(): boolean {
    return this.wish.overdue
  }

  /* On a station all he can do is what he came for. */
  serves(act: Act): boolean {
    const { at: { down, stop }, wish: { now } } = this
    return now === null || stop !== null || leadsTo(now, act, { down, here: down && this.here })
  }

  /* The iron he goes for: what is in sight; at his first mending also what is a walk away; and while she can not fly on, whatever lies on this ground, however far. */
  private get iron(): Cell | null {
    const { ground: { irons }, at: { land: { ports: { needs } } }, ports: { finds: { lore } } } = this
    return irons.next ?? (!fliesOn(needs) ? irons.far : mendsFirst(lore, needs) ? irons.reach : null)
  }

  private get lies(): Lies {
    const { wish: { id }, about, iron, ground: { shore } } = this
    const piece = this.pieces.get(FOR[id ?? 'old'] ?? 'eye') ?? null
    return id === null ? { cell: null, here: false } : liesOf(id, about, { shore, iron, piece, hopes: id === 'sow' && this.hopes })
  }

  /* Life would take on the world he is down on. */
  private get hopes(): boolean {
    const { at: { land }, ports: { scene: { rounds, flight: { system } } } } = this
    const key = land.works.bench.yard.key
    return key !== null && rounds?.hoping('sow').some((w) => w.moon === key.moon && system.facts.planets[w.planet].slot === key.slot) === true
  }

  /* What he wishes for can be had on this ground, or he bears it already. */
  private get here(): boolean {
    return this.lies.here
  }

  /* He did what the first of its pictures shows: she is where she can come down, or he bears what he went for. */
  private get half(): boolean {
    const { at: { land: { phase, ports: { needs }, works: { hands: { held, spots } } }, down, touch }, wish: { id } } = this
    if (id === 'ground') {
      return down || touch.ringed !== null
    }
    const kind = down && phase !== 'none' ? held.item?.kind : undefined
    return id === 'air' ? kind !== undefined && isBall(kind) : id === 'mend' && down && (kind === 'iron' || needs.hold.length > 0 || spots.seams.some((k) => k.left > 0))
  }

  step(dt: number, moment: Moment): void {
    const { at: { down, stop }, ports: { scene: { beacon }, post, finds: { lore, reads } }, wish, ready } = this
    ready.step(dt)
    this.sees(dt)
    this.searches(dt)
    this.passes(dt)
    this.spells.step(dt, wish.glad ? null : wish.id, lore.finds + reads, this.beside, !down && stop === null)
    this.spells.night(down ? worldKey(this.at.land) : null, isDark(this.at.land), this.at.land.phase === 'foot')
    this.asked()
    const { thinking, glad } = wish
    wish.step(dt, { ...moment, quiet: moment.quiet && ready.done, away: this.bare > BARE, half: this.half })
    this.says(dt, thinking, glad)
    if (post?.out === true && post.yard !== null && lore.times(YARD) === 0) {
      lore.did(YARD)
    }
    if (beacon !== null) {
      this.rings(beacon, down || stop !== null)
    }
    this.marks(dt, moment.hides || moment.hurt === true)
  }

  /* A click on its pictures: he thinks of it once more, and the ring round it answers. */
  private asked(): void {
    const { ports: { input, scene: { beacon } }, wish, p } = this
    if (p !== null && input.seen && wish.over(p, input.px, input.py) && input.tap()) {
      wish.recall()
      beacon?.calls()
    }
  }

  /* His body, as a thought has just come or something came true. */
  private says(dt: number, thinking: boolean, glad: boolean): void {
    const { at: { down, stop }, wish, gesture } = this
    if (down && stop === null) {
      if (wish.thinking && !thinking && wish.id !== null) {
        gesture.thinks(wish.id, this.lies.cell)
      } else if (wish.glad && !glad) {
        gesture.glad()
      }
      gesture.step(dt)
    }
  }

  /* On a station, and in her on a ground, it stays as it was. */
  private passes(dt: number): void {
    const { at: { land, down, stop }, ports, hand, pieces, ground: { irons } } = this
    if (stop === null && !down) {
      inSpace(dt, hand, ports)
    } else if (stop === null && land.phase === 'foot') {
      onGround(dt, hand, land, { iron: irons.next, eye: pieces.get('eye') ?? null, jump: pieces.get('jump') ?? null, mask: pieces.get('mask') ?? null, cloak: pieces.get('cloak') ?? null })
    }
  }

  /* She is at what stands here, or not far from it. */
  private get beside(): boolean {
    const { post, scene: { flight: { ship } } } = this.ports
    return post !== null && (post.busy || post.berth.within(ship, SPELLS.near))
  }

  /* What he sees as he goes about: the iron and the water, and the piece for a part, which he keeps in mind for as long as it lies there. */
  private sees(dt: number): void {
    const { at: { land, down }, ports: { finds: { trodden } }, since, pieces, iron, ground: { shore } } = this
    const { afoot: { pilot }, works: { hands: { held, spots }, bench: { yard } } } = land
    const { key } = yard
    const spot = down && key !== null ? `${key.slot}/${key.moon}/${key.spot}` : null
    if (spot !== this.spot) {
      this.spot = spot
      since.iron = since.water = Infinity
      pieces.clear()
    }
    if (spot === null || key === null || land.phase !== 'foot') {
      return
    }
    since.iron = iron !== null || held.item?.kind === 'iron' || spots.seams.some((k) => k.left > 0) ? 0 : since.iron + dt
    since.water = shore !== null ? 0 : since.water + dt
    this.due -= dt
    if (this.due > 0) {
      return
    }
    this.due = LOOKS
    const kind = land.fall === null ? undefined : kindOf(land.fall.prep)
    trodden.stands(key, kind)
    for (const lack of ['iron', 'water'] as const) {
      if (since[lack] === 0) {
        trodden.marks(key, lack, false, kind)
      }
    }
    if (!yard.things.some((k) => k.kind === 'iron')) {
      trodden.spent(key, 'iron', kind)
    }
    for (const limb of ALL) {
      const known = pieces.get(limb)
      if (known !== undefined && !yard.things.some((k) => k === known)) {
        pieces.delete(limb)
      }
      if (isGarb(limb) && land.works.hands.gear.suit.wore(limb)) {
        pieces.delete(limb)
        continue
      }
      const next = nearestThing(land, pilot, GROUND_CUE.sees, (k) => k.kind === LYING[limb])
      if (next !== null) {
        pieces.set(limb, next)
      }
    }
  }

  /* On his way down, in her, and with something else in his arms it stays as he found it on foot. */
  private searches(dt: number): void {
    const { at: { land, down }, wish: { now, id, glad } } = this
    const { item } = land.works.hands.held
    const other = id === 'mend' && item !== null && item.kind !== 'iron'
    if (!down || glad || now === null || !now.below || id === 'ground' || (this.here && !other)) {
      this.bare = 0
    } else if (land.phase === 'foot' && !other) {
      this.bare += dt
      const { key } = land.works.bench.yard
      const lack = LACKS[id ?? 'look']
      if (this.bare > BARE && key !== null && lack !== undefined) {
        this.ports.finds.trodden.marks(key, lack, true)
      }
    }
  }

  private rings(beacon: { aim: ReturnType<typeof aimOf> }, held: boolean): void {
    const { ports: { scene: { voice, flight: { ship } }, post }, wish: { id, glad }, about } = this
    const aim = id === null || held || glad ? null : aimOf(id, about, (need) => voice?.marks.nearest(need, ship) ?? null, beacon.aim)
    const wished = aim !== null && isBerth(aim)
    if (post !== null) {
      post.calls.wished = wished
    }
    beacon.aim = wished && post?.calls.lit === true ? null : aim
  }

  /* `other`: he can not go there, or has something else to see to. */
  private marks(dt: number, other: boolean): void {
    const { at: { land, down }, wish: { id, glad }, edge } = this
    const { afoot: { pilot }, near, board, villages: { afar } } = land
    if (other || !down || land.phase !== 'foot' || id === null || glad || pilot.aloft) {
      edge.leave()
      afar.quiet = false
      return
    }
    const { cell } = this.lies
    edge.step(dt, id, id === 'people' && cell !== land.ship ? null : cell, cell === land.ship, pilot, near, board.sillUp)
    afar.quiet = edge.share > 0
  }

  /* He who thinks, or she he is in, in the picture. */
  get him(): { x: number; y: number; half: number } {
    const { at: { land, down, stop }, ports: { scene: { flight }, post } } = this
    if (!down) {
      return stop !== null && stop === post ? himAt(post) : { x: flight.lens.px, y: flight.lens.py, half: flight.size / 2 }
    }
    const { near, here, phase, ship, afoot: { pilot } } = land
    const half = (phase === 'foot' ? GROUND_CUE.body.high : GROUND_CUE.ship) / 2
    const { col, row } = phase === 'foot' ? pilot : ship
    return { x: near.across(here.x(col)), y: near.down(here.y(row, col) - half), half: half * near.z }
  }

  paint(s: Screen): void {
    this.p = { w: s.w, h: s.h }
    this.edge.paint(s)
    this.wish.paint(s, this.him, this.ports.scene.rounds?.shown)
  }
}
