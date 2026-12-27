import type { BeltPost } from '../belt/beltPost'
import type { Screen } from '../base/screen'
import type { Guide } from '../dash/answer/guide'
import type { Hands } from '../dash/answer/want'
import { Wanted } from '../dash/answer/wanted'
import { GroundCard } from '../dash/card/groundCard'
import type { Input } from '../flight/input'
import { PARTS } from '../flight/ship.constants'
import type { Finds } from '../hands/finds'
import type { Act, Cue, Place, Spot, Talk } from '../hints/cue'
import { FORE } from '../land/ground/ground.constants'
import { GroundCues } from '../hints/groundCues'
import { FirstLook } from '../hints/near/firstLook'
import { pinned, seenFrom } from '../hints/placing'
import { SkyCues } from '../hints/skyCues'
import type { LandScene, Phase } from '../land/landScene'
import type { Post } from '../station/post'
import type { FlightScene } from './flightScene'

/* She is on her way, or out in space. */
const QUIET: ReadonlySet<Phase> = new Set(['none', 'down', 'up', 'hop'])
const PASSING: ReadonlySet<Phase> = new Set([...QUIET, 'set', 'in'])

const handsOf = ({ works: { hands: { spots, held } } }: LandScene, down: boolean): Hands => ({ set: spots.seams.flatMap((k) => (k.left > 0 ? PARTS.filter((part) => part === k.part) : [])), bears: down ? (held.item?.kind ?? null) : null })

/* Where he is just now. */
interface Where {
  readonly land: LandScene
  readonly down: boolean
  readonly asleep: boolean
  /* The whole system is in the picture. */
  readonly whole: boolean
  /* What she lies at or is drawn to. */
  readonly stop: Post | BeltPost | null
}

interface TellingPorts {
  scene: FlightScene
  input: Input
  finds: Finds
  calm: boolean
  /* What stands at this star, and may be in her reach. */
  post: Post | null
  did(act: Act): void
  leaps(): boolean
}

/* What is told of the flight and of a ground, without words: what can be done now, her card, and what she wants most. */
export class Telling implements Talk {
  private readonly sky: SkyCues
  private readonly ground: GroundCues
  private readonly card: GroundCard
  private readonly wanted: Wanted
  private readonly look: FirstLook
  private tip = false

  constructor(private readonly at: Where, private readonly ports: TellingPorts) {
    const { scene, input, finds, calm } = ports
    this.sky = new SkyCues(scene, finds, ports)
    this.ground = new GroundCues(at.land, input, ports.did)
    const guide: Guide = { where: (by) => scene.voice?.guide.where(by) ?? null }
    this.card = new GroundCard(at.land, input, finds.lore, guide, calm)
    this.look = new FirstLook(at.land, finds.lore, this.ground.irons, calm)
    this.wanted = new Wanted(scene.flight.needs, finds.lore, () => handsOf(at.land, at.down), guide)
  }

  private get here(): GroundCues | SkyCues {
    return this.at.down ? this.ground : this.sky
  }

  private get offer(): Cue | null {
    return this.ports.post?.offer ?? null
  }

  get place(): Place {
    const { whole, stop, down } = this.at
    return (whole ? null : stop?.place) ?? (down ? this.ground.place : this.sky.placeBy(this.offer))
  }

  cues(): readonly Cue[] {
    const { land, whole, stop, down } = this.at
    if (whole) {
      return this.sky.cues(null)
    }
    if (stop !== null && stop.place !== null) {
      return stop.cues()
    }
    if (!down) {
      return this.sky.cues(this.offer, this.ports.scene.voice?.stands ?? null)
    }
    /* One thing is told at a time. */
    return stop === null && this.card.asked !== null ? [] : this.ground.cues().map((cue) => seenFrom(land.near, cue))
  }

  holds(code: string): Cue | null {
    const { land, whole, stop, down } = this.at
    if (whole || stop !== null) {
      return null
    }
    const cue = this.here.holds(code)
    return down && cue !== null ? seenFrom(land.near, cue) : cue
  }

  pin(x: number, y: number): () => Spot {
    const { down, land } = this.at
    return down ? pinned(land.near, land.here, x, y) : () => ({ x, y })
  }

  /* She tells of herself: what she wants most, or the answer of one of her gauges. */
  get wants(): boolean {
    return this.wanted.stands || (!this.at.down && (this.ports.scene.voice?.card.open ?? 0) > 0.05)
  }

  get stands(): Spot | null {
    const { land: { afoot: { pilot }, ship, phase }, stop } = this.at
    if (stop === null) {
      const at = phase === 'foot' ? pilot : phase === 'low' ? ship : null
      return at && { x: at.col, y: at.row / FORE }
    }
    return stop.out ? (('station' in stop ? stop.station : stop.rock)?.walker.middle ?? null) : null
  }

  /* His hands or her engines are at something, or something is told already. */
  get busy(): boolean {
    const { at: { land, stop, down, whole }, ports: { scene } } = this
    if (this.wanted.stands) {
      return true
    }
    if (!down) {
      return !whole && stop === null && (this.sky.busy || (scene.voice?.answers.of ?? null) !== null)
    }
    const { works: { hands }, afoot: { pilot }, glass, phase } = land
    return hands.busy || pilot.aloft || glass.scan.up.x > 0.1 || this.card.card.open > 0.05 || PASSING.has(phase)
  }

  /* While a tip stands nothing else speaks by itself. */
  tipped(on: boolean): void {
    this.tip = on
  }

  /* Something else is before him than what she wants. */
  private get speaks(): boolean {
    if (this.tip) {
      return true
    }
    const { at: { land, stop, down, asleep, whole }, ports: { scene } } = this
    return down ? asleep || this.look.on || land.danger.alarm || land.glass.scan.up.x > 0.1 || this.card.card.open > 0.05 || QUIET.has(land.phase) : stop !== null || whole || scene.share < 1 || this.looks || (scene.voice?.card.open ?? 0) > 0.05
  }

  /* What she told of herself before is over: nothing of it comes back later. */
  hush(): void {
    this.ports.scene.voice?.rest()
    this.card.rest()
  }

  /* He looks about with her light, whose key is told then. */
  private get looks(): boolean {
    return (this.ports.scene.scout?.ray.up.x ?? 0) > 0.1
  }

  step(dt: number): void {
    this.ports.scene.voice?.hush(this.tip || this.looks)
    this.wanted.step(dt, this.speaks)
  }

  onGround(dt: number): void {
    this.ground.step(dt)
    this.look.step(dt)
    this.card.step(dt)
  }

  inSky(dt: number): void {
    this.sky.step(dt)
  }

  paint(s: Screen): void {
    const { down, land } = this.at
    if (down) {
      this.look.paint(s)
      this.card.paint(s)
    }
    this.wanted.paint(s, down ? land.board.sillUp : this.ports.scene.share)
  }
}
