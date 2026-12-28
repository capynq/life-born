import type { Cradle } from '../../features/acts/cradle'
import { Kind } from '../../sim/bodies'
import { Dissolve } from '../base/dissolve'
import type { Needs } from '../flight/needs'
import type { Input } from '../flight/input'
import type { Finds, FindsState } from '../hands/finds'
import type { Act } from '../hints/cue'
import type { Pose } from '../paint/shipPaint'
import type { Backdrop } from '../play/backdrop'
import type { FlightScene } from '../play/flightScene'
import type { Landings } from '../play/landings'
import type { Loop } from '../play/loop'
import type { StarWatch } from '../play/starWatch'
import { livedAt, type WorldNews } from '../play/worldNews'
import type { Universe } from '../sky/universe'
import type { SkyView } from '../sky/view'
import type { Link } from '../start/link'
import { starFactsAt, type StarFacts } from '../system/starFacts'
import type { StorySystem } from '../system/storySystem'
import { Chart, noMarks, type StarNote } from '../map/stars/chart'
import { Draw, notchesOf } from '../map/draw'
import { MapScene } from '../map/mapScene'
import { MapSky } from '../map/mapSky'
import { oldLight, type Charted } from '../map/stars/oldLight'
import { Reading } from '../map/stars/reading'
import { chartedOf, marksFrom, noteOf, worldsOf } from '../map/stars/noted'
import { lightsRound, yearsOf, type Knows, type Way } from '../map/stars/reach'
import { OLD } from '../map/map.constants'
import type { Wheel } from '../map/wheel'
import type { Coming } from './coming'
import { fold } from './fold/fold'
import { Leap } from './leap'
import type { JumpLook, Leaving } from './look/jumpLook'
import { still } from './look/still'
import { Passage } from './passage'
import { fuelAfter } from './price'
import { indexIn, thereAt, type There } from './there'
import { makersAt } from '../station/ofPeople'
import { withStation, type Stations, type Stood } from '../station/ofStar'
import type { Nearby } from '../station/relay/relay'
import { nearbyOf } from '../station/relay/nearby'
import { KEYS } from '../flight/keys.constants'

/* What the ship can do besides flying. Nothing here sets it: her growth does. */
export interface Grown extends Stations {
  jump: boolean
}

export interface VoyageState {
  grown: Grown
  chart: StarNote[]
}

/* Of what shines, not of where she may go. */
const NOWHERE: Knows = { jumps: false, sights: false, been: () => false, worlds: () => false }

/* The star she is at, as far as the map wants to know it. */
export interface Here {
  cradle: Cradle
  since: number
  /* Of her first world here, null until its surface is there. */
  turn(): number | null
  scene: FlightScene
  landings: Landings
  finds: Finds
  watch: StarWatch
  news: WorldNews
  backdrop: Backdrop
}

export interface VoyagePorts {
  loop: Loop
  link: Link
  sky: Universe
  input: Input
  needs: Needs
  calm: boolean
  wheel: Wheel
  /* Hears of an act the hints show. */
  did(act: Act): void
  here(): Here | null
  /* Writes down where and how she is. */
  keep(): void
  /* She leaves her star; until she is at one again nothing is written down. */
  part(): void
  arrive(there: There, view: SkyView, ship: Pose, coming: Coming): void
  lost(): void
}

/* The map and the way from star to star: what she knows of them, when the view is drawn back, and what a leap costs. */
export class Voyage {
  readonly chart = new Chart()
  readonly grown: Grown = { jump: false }
  private readonly draw: Draw
  private readonly mapSky: MapSky
  readonly fade = new Dissolve()
  /* How a jump looks: her heart makes it. */
  private readonly look: JumpLook
  /* The planet she stood on when it was last written down. */
  private stood = -1
  /* Stars she is told of, being set beside the sky. */
  private reading: Reading | null = null

  constructor(private readonly ports: VoyagePorts) {
    this.draw = new Draw(ports.wheel, ports.input, ports.calm ? ports.loop.cut : null)
    this.mapSky = new MapSky(ports.sky)
    this.look = ports.calm ? still : fold
  }

  get state(): VoyageState {
    return { grown: { ...this.grown }, chart: this.chart.state }
  }

  restore({ grown, chart }: Partial<VoyageState>): void {
    this.grown.jump ||= grown?.jump === true
    this.grown.station = grown?.station ?? this.grown.station
    this.grown.relay = grown?.relay ?? this.grown.relay
    if (chart !== undefined) {
      this.chart.restore(chart)
    }
  }

  /* Once a frame of the page, before its scene. */
  step(dt: number): void {
    const { loop, needs, input } = this.ports
    this.grown.jump ||= needs.grown.has('jump')
    const here = this.ports.here()
    this.reading?.step()
    this.reading = this.reading?.done === true ? null : this.reading
    const free = here !== null && loop.now === here.landings && !here.landings.asleep && !here.landings.out
    const map = loop.now instanceof MapScene
    if (here !== null) {
      const { chart } = here.scene.dash
      chart.open = map
      if (chart.step(dt, input, map || (free && (here.landings.down || here.scene.share >= 1)))) {
        this.draw.press()
      }
    }
    if (here === null || !free) {
      /* Without a star she drifts, and the wheel is the opening's. */
      if (here !== null && !map) {
        const asked = this.asked()
        if (loop.now === here.landings && !here.landings.asleep) {
          this.draws(here, asked)
        }
      }
      return
    }
    if (here.landings.on !== this.stood) {
      this.stood = here.landings.on
      this.note(here)
    }
    this.draws(here, this.asked())
    if (this.draw.asked()) {
      this.open(here)
    }
  }

  /* The wheel draws the view back from her, or from him and what he is at, to the whole of her system and no farther; on a ground it brings the view to him and back, and never leads away from the world. */
  private draws({ landings, scene: { flight: { whole } } }: Here, { turned, home }: { turned: number; home: boolean }): void {
    const { stop } = landings
    const goes = home && !landings.told.shuts()
    if (landings.down) {
      landings.land.near.turn(turned)
      return
    }
    if (stop?.turn(turned) !== true) {
      whole.turn(turned)
    }
    if (goes) {
      (stop ?? whole).home()
    }
  }

  /* The way back shuts a card of hers before it leads anywhere. Taken every frame she has a star: what was asked in vain does nothing later either. */
  private asked(): { turned: number; home: boolean } {
    const { wheel, input } = this.ports
    return { turned: wheel.take() + notchesOf(input), home: input.took(KEYS.back[0]) }
  }

  private get year(): number {
    return this.ports.link.frame?.worldYear ?? 0
  }

  private note({ cradle, since, turn, watch, finds, news, landings, scene }: Here): void {
    const { link } = this.ports
    const was = this.chart.of(cradle.hostId)
    const seen = { cradle, since, turn: turn(), facts: scene.flight.system.facts, finds, dead: watch.star !== 'burns', year: link.frame?.worldYear ?? 0, on: landings.on, peopled: (slot: number) => news.hasPeople(slot), lakes: (slot: number) => scene.rounds?.lakes(slot) ?? null }
    this.chart.keep(noteOf(seen, was))
  }

  private open(here: Here): void {
    const { link, loop, input, calm, keep, did } = this.ports
    const { landings, scene, cradle, backdrop, finds: { lore } } = here
    link.look()
    this.note(here)
    if (landings.down) {
      input.see(1, 0, 0)
      landings.land.works.line.frees()
    }
    did('map')
    loop.go(new MapScene({
      landings, scene, input, calm, sky: this.mapSky, behind: backdrop.seen, matter: link.matter, starId: cradle.hostId,
      chart: this.chart, lore, draw: this.draw, jumps: this.grown.jump, look: this.look,
      worlds: (id) => (this.factsOf(id)?.planets.length ?? 0) > 0,
      year: () => this.year,
      gathers: keep,
      read: (id) => this.read(id),
      leap: (way, view, ship, leaving) => this.leap(here, way, view, ship, leaving),
      done: () => loop.go(landings),
    }))
  }

  private factsOf(id: number): StarFacts | null {
    const { frame, seed } = this.ports.link
    const index = frame === null ? -1 : indexIn(frame, id)
    return frame === null || index < 0 || frame.kind[index] !== Kind.Star ? null : starFactsAt(frame, seed, index)
  }

  /* Whether a star shines on with the worlds it had. */
  private readonly stands = ({ star, sys }: Stood): boolean => {
    const facts = this.factsOf(star)
    return facts !== null && facts.sysId === sys && facts.planets.length > 0
  }

  /* What is hers at a star she comes to, and the dark station if it is there. */
  placed(system: StorySystem, finds: FindsState): FindsState {
    return withStation(this.grown, system, finds, { fresh: !this.chart.been(system.facts.starId), stands: this.stands, empty: this.empty(system) })
  }

  /* No people that is alive has its yard at this star. */
  private empty({ facts: { sysId } }: StorySystem): boolean {
    const { frame, seed } = this.ports.link
    return frame === null || makersAt(frame, seed, sysId) === null
  }

  /* An old chart is set into her: the stars about this one as they were when it was drawn. */
  learn(home: number, seed: number): void {
    if (this.grown.station !== undefined) {
      this.grown.station = { ...this.grown.station, taken: true }
    }
    const { year } = this
    this.tell(home, (near) => void this.chart.learn(oldLight(near, year, seed)))
  }

  /* A relay calls again: the stars about this one as they are now. */
  hear(home: number): void {
    if (this.grown.relay !== undefined) {
      this.grown.relay = { ...this.grown.relay, taken: true }
    }
    const { year, ports: { link } } = this
    const lived = link.frame === null ? new Set<number>() : livedAt(link.frame)
    this.tell(home, (near) => this.chart.hear(near.map(({ id, worlds, water }) => ({ id, year, worlds, marks: { ...noMarks(), water, people: lived.has(id) } }))))
  }

  private tell(home: number, read: (near: readonly Charted[]) => void): void {
    const { link, keep } = this.ports
    link.look()
    const { frame, matter } = link
    if (frame === null) {
      return
    }
    const years = frame.worldYear / Math.max(1e-9, frame.time)
    this.reading = new Reading({
      ids: lightsRound(matter, home, NOWHERE).slice(0, OLD.among).filter(({ kind }) => kind === Kind.Star).map(({ id }) => id),
      charted: (id) => {
        const facts = this.factsOf(id)
        return facts === null ? null : chartedOf(facts, years)
      },
      read: (near) => {
        read(near)
        keep()
      },
    })
  }

  /* The stars about one, as the glass of a relay shows them. */
  around(home: number): readonly Nearby[] {
    const { link } = this.ports
    link.look()
    return link.frame === null ? [] : nearbyOf(lightsRound(link.matter, home, NOWHERE), livedAt(link.frame))
  }

  /* What is still being read is known at once: she leaves, or the page does. */
  finish(): void {
    this.reading?.finish()
    this.reading = null
  }

  /* From afar her light tells how many worlds a star has, and what is on them. */
  private read(id: number): void {
    const facts = this.factsOf(id)
    const { frame } = this.ports.link
    this.chart.read(id, facts === null ? [] : worldsOf(facts), this.year, facts === null ? undefined : marksFrom(facts, frame !== null && livedAt(frame).has(id)))
    this.ports.did('read')
  }

  private leap(here: Here, { home, to, lights }: Way, view: SkyView, ship: Pose, leaving: Leaving): void {
    const { link, loop, sky, needs, input, calm, part, did } = this.ports
    const years = yearsOf(to.units)
    this.stood = -1
    this.finish()
    did('leap')
    part()
    const passage = new Passage(link.tempo, this.year, years)
    loop.go(new Leap({
      scene: here.scene, universe: sky, needs, input, calm, fade: this.fade, home, to, lights, years, look: this.look, leaving,
      over: () => passage.over(link.frame),
      done: (at, pose, coming) => this.land([to.id, here.cradle.hostId], to.units, at, pose, coming),
    }, view, ship))
  }

  /* She comes out at the star she meant; when it burnt out on the way, at the one she left. */
  private land(ids: readonly number[], units: number, view: SkyView, ship: Pose, coming: Coming): void {
    const { link, needs, arrive, lost } = this.ports
    const { frame, seed } = link
    needs.fuel = fuelAfter(needs.fuel, units)
    link.look()
    for (const id of ids) {
      const there = frame === null ? null : thereAt(frame, seed, id, this.chart.of(id))
      if (there !== null) {
        arrive(there, view, ship, coming)
        return
      }
    }
    lost()
  }
}
