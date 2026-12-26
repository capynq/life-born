import type { BeltPost } from '../belt/beltPost'
import type { Screen } from '../base/screen'
import { lookKey, type Guide } from '../dash/answer/guide'
import { Wanted } from '../dash/answer/wanted'
import { GroundCard } from '../dash/card/groundCard'
import type { Input } from '../flight/input'
import { PARTS } from '../flight/ship.constants'
import type { Finds } from '../hands/finds'
import type { Act, Cue, Place, Spot } from '../hints/cue'
import { GroundCues } from '../hints/groundCues'
import { pinned, seenFrom } from '../hints/placing'
import { SkyCues } from '../hints/skyCues'
import type { LandScene, Phase } from '../land/landScene'
import type { Post } from '../station/post'
import type { FlightScene } from './flightScene'

/* She is on her way, or out in space. */
const QUIET: ReadonlySet<Phase> = new Set(['none', 'down', 'up', 'hop'])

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
  did(act: Act): void
  leaps(): boolean
}

/* What is told of the flight and of a ground, without words: what can be done now, her card, and what she wants most. */
export class Telling {
  private readonly sky: SkyCues
  private readonly ground: GroundCues
  private readonly card: GroundCard
  private readonly wanted: Wanted

  constructor(private readonly at: Where, private readonly ports: TellingPorts) {
    const { scene, input, finds, calm } = ports
    this.sky = new SkyCues(scene, finds, ports)
    this.ground = new GroundCues(at.land, input, ports.did)
    const guide: Guide = { key: () => lookKey(input, !at.down), where: (by) => scene.voice?.guide.where(by) ?? null }
    this.card = new GroundCard(at.land, input, finds.lore, guide, calm)
    this.wanted = new Wanted(scene.flight.needs, finds.lore, () => at.land.works.hands.spots.seams.flatMap((k) => (k.left > 0 ? PARTS.filter((part) => part === k.part) : [])), guide)
  }

  private get here(): GroundCues | SkyCues {
    return this.at.down ? this.ground : this.sky
  }

  get place(): Place {
    return this.at.whole ? this.sky.place : (this.at.stop?.place ?? this.here.place)
  }

  cues(): readonly Cue[] {
    const { land, whole, stop, down } = this.at
    if (whole) {
      return this.sky.cues()
    }
    /* One thing is told at a time. */
    if (stop === null && (down ? this.card.asked : (this.ports.scene.voice?.answers.of ?? null)) !== null) {
      return []
    }
    return stop !== null && stop.place !== null ? stop.cues() : down ? this.ground.cues().map((cue) => seenFrom(land.near, cue)) : this.sky.cues()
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

  /* Something else is before him than what she wants. */
  private get speaks(): boolean {
    const { at: { land, stop, down, asleep, whole }, ports: { scene } } = this
    return down ? asleep || land.danger.alarm || this.card.card.open > 0.05 || QUIET.has(land.phase) : stop !== null || whole || scene.share < 1 || (scene.voice?.card.open ?? 0) > 0.05
  }

  /* What she told of herself before is over: nothing of it comes back later. */
  hush(): void {
    this.ports.scene.voice?.rest()
    this.card.rest()
  }

  step(dt: number): void {
    this.wanted.step(dt, this.speaks)
  }

  onGround(dt: number): void {
    this.ground.step(dt)
    this.card.step(dt)
  }

  inSky(dt: number): void {
    this.sky.step(dt)
  }

  paint(s: Screen): void {
    const { down, land } = this.at
    if (down) {
      this.card.paint(s)
    }
    this.wanted.paint(s, down ? land.board.sillUp : this.ports.scene.share)
  }
}
