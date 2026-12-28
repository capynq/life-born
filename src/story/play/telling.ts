import type { BeltPost } from '../belt/beltPost'
import type { Screen } from '../base/screen'
import type { Guide } from '../dash/answer/guide'
import { GroundCard } from '../dash/card/groundCard'
import type { Input } from '../flight/input'
import type { GlobeClient } from '../globes/globeClient'
import type { Finds } from '../hands/finds'
import type { Act, Cue, Place, Spot, Talk, Waits } from '../hints/cue'
import { FORE } from '../land/ground/ground.constants'
import { MOMENT } from '../hurt/hurt.constants'
import { GroundCues } from '../hints/groundCues'
import { Dull } from '../hints/echo/dull'
import type { Body } from '../hints/near/clear'
import { FirstLook } from '../hints/near/firstLook'
import type { Key } from '../hints/hints.constants'
import { pinned, seenFrom } from '../hints/placing'
import { SkyCues } from '../hints/skyCues'
import type { LandScene, Phase } from '../land/landScene'
import type { Post } from '../station/post'
import { atHim } from '../suit/hints/cues'
import { paintDoff } from '../suit/look/doffing'
import { Aims } from '../wish/aims'
import type { FlightScene } from './flightScene'

/* She is on her way, or out in space. */
const QUIET: ReadonlySet<Phase> = new Set(['none', 'down', 'up', 'hop'])
const PASSING: ReadonlySet<Phase> = new Set([...QUIET, 'set', 'in'])

/* Where he is just now. */
export interface Where {
  readonly land: LandScene
  readonly down: boolean
  readonly asleep: boolean
  /* The whole system is in the picture. */
  readonly whole: boolean
  /* What she lies at or is drawn to. */
  readonly stop: Post | BeltPost | null
  /* Where in the picture the landing ring stands on the place he goes for, and whether it stands anywhere. */
  readonly touch: { readonly led: Spot | null; readonly ringed: object | null }
}

export interface TellingPorts {
  scene: FlightScene
  input: Input
  finds: Finds
  globes: GlobeClient
  /* The game's own time when she came to this star. */
  since: number
  calm: boolean
  /* What stands at this star, and may be in her reach. */
  post: Post | null
  did(act: Act): void
  leaps(): boolean
}

/* What is told of the flight and of a ground, without words: what can be done now, her card, and the one thing he goes for. */
export class Telling implements Talk {
  private readonly sky: SkyCues
  private readonly ground: GroundCues
  private readonly card: GroundCard
  private readonly aims: Aims
  private readonly look: FirstLook
  private readonly dulls: Dull
  private tip = false
  hint: Body | null = null
  private rests = false
  /* What the tip tells of can not wait. */
  private urgent = false

  constructor(private readonly at: Where, private readonly ports: TellingPorts) {
    const { scene, input, finds, calm } = ports
    this.sky = new SkyCues(scene, finds, ports, () => at.touch.led)
    this.ground = new GroundCues(at.land, input, ports.did)
    const guide: Guide = { where: (by) => scene.voice?.guide.where(by) ?? null }
    this.card = new GroundCard(at.land, input, finds.lore, guide, calm)
    this.look = new FirstLook(at.land, finds.lore, this.ground.irons, calm)
    this.aims = new Aims(at, ports, this.ground)
    this.dulls = new Dull(at.land)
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
    const { stands } = this.card
    return this.ground.cues().map((cue) => seenFrom(land.near, cue)).map((cue) => (stands === null ? cue : { ...cue, clear: [...(cue.clear ?? []), stands] }))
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

  get stands(): Spot | null {
    const { land: { afoot: { pilot }, ship, phase }, stop } = this.at
    if (stop === null) {
      const at = phase === 'foot' ? pilot : phase === 'low' ? ship : null
      return at && { x: at.col, y: at.row / FORE }
    }
    return stop.out ? (('station' in stop ? stop.station : stop.rock)?.walker.middle ?? null) : null
  }

  /* His hands or her engines are at something, or he thinks. */
  get busy(): boolean {
    return this.aims.thinks || this.works
  }

  get thinks(): boolean {
    return this.aims.thinks
  }

  /* His thought is about to come. */
  get waits(): Waits {
    return this.aims.waits
  }

  serves(act: Act): boolean {
    return this.aims.serves(act)
  }

  dull(key: Key): boolean {
    const { stop, down } = this.at
    const out = stop?.out === true ? ('station' in stop ? stop.station : stop.rock) : null
    return this.lies ? false : out === null ? down && this.dulls.on(key) : Dull.out(out, key)
  }

  /* Out on a rock the picture is the rock's own. */
  get him(): (Spot & { half: number }) | null {
    const { stop, asleep, whole } = this.at
    return asleep || whole || (stop !== null && stop !== this.ports.post) ? null : this.aims.him
  }

  private get works(): boolean {
    const { at: { land, stop, down, whole } } = this
    if (!down) {
      return !whole && stop === null && this.sky.busy
    }
    const { works: { hands }, afoot: { pilot }, glass, phase } = land
    return hands.busy || hands.doff.share > 0 || this.look.on || pilot.aloft || pilot.climb > 0 || glass.scan.up.x > 0.1 || PASSING.has(phase)
  }

  /* While a tip stands nothing else speaks by itself. */
  tipped(on: boolean, rests = false, urgent = false): void {
    this.tip = on
    this.rests = rests
    this.urgent = urgent
  }

  /* Something else is before him than what he goes for: never a card under the pointer, which may rest there for as long as he likes; nor while he looks about with her light, whose key is told then; and the quiet after a tip belongs to a thought that waited too long. */
  private get speaks(): boolean {
    if ((this.tip && !(this.rests && this.aims.overdue)) || this.hurt) {
      return true
    }
    const { at: { land, stop, down, asleep, whole }, ports: { scene } } = this
    return down ? asleep || atHim(land) || this.look.on || land.danger.alarm || land.glass.scan.up.x > 0.1 || QUIET.has(land.phase) : (stop !== null && stop !== this.ports.post) || whole || scene.share < 1 || (scene.scout?.ray.up.x ?? 0) > 0.1
  }

  /* A blow has just struck him: that is a need of its own, and what he goes for waits. If it left more than a scratch, to be made well is what he goes for as soon as one has seen it. */
  private get hurt(): boolean {
    const { hurts } = this.ports.scene.flight.needs
    return hurts.fresh && (hurts.since < MOMENT.told || !hurts.lasting)
  }

  /* He is hurt and lies there: he thinks of nothing and hears nothing. */
  private get lies(): boolean {
    const { land: { ashore, afoot: { pilot } }, stop } = this.at
    return ashore.falling.on || pilot.down > 0 || (stop !== null && 'station' in stop && stop.station.afloat.lies)
  }

  /* Her card is shut; false when none is open. */
  shuts(): boolean {
    return this.at.down ? this.card.shuts() : (this.ports.scene.voice?.answers.shuts() ?? false)
  }

  /* What she told of herself before is over: nothing of it comes back later. */
  hush(): void {
    this.ports.scene.voice?.rest()
    this.card.rest()
  }

  step(dt: number): void {
    const { at: { land, down, asleep, whole }, hurt } = this
    /* He asked her by the key, and reads: his thought makes room, and comes again after that. */
    const reads = down ? this.card.byKey : this.ports.scene.voice?.answers.byKey === true
    const breaks = hurt || reads || whole || this.urgent || (down && (land.danger.alarm || land.hunters.near !== null || land.works.hands.doff.share > 0 || atHim(land) || land.afoot.pilot.suit?.spread === true))
    const works = down && this.works
    if (this.ports.scene.rounds !== null) {
      this.ports.scene.rounds.keeps = [this.hint, this.aims.stands, this.ports.scene.voice?.stands ?? null].filter((k) => k !== null)
    }
    this.aims.step(dt, { quiet: !this.speaks && !works, works, breaks, hides: asleep || this.lies, hurt })
  }

  onGround(dt: number): void {
    this.ground.step(dt)
    this.dulls.step()
    this.look.step(dt)
    this.card.step(dt, this.aims.thinks)
  }

  inSky(dt: number): void {
    this.sky.step(dt)
  }

  paint(s: Screen): void {
    const { down } = this.at
    if (down) {
      this.look.paint(s)
      this.card.paint(s)
      paintDoff(s, this.at.land)
    }
    this.aims.paint(s)
  }
}
