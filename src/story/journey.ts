import type { Cradle } from '../features/acts/cradle'
import { CRADLE } from '../features/acts/cradle.constants'
import { Kindle } from './adrift/kindle'
import { BeltPost } from './belt/beltPost'
import { BeltBook } from './belt/kept'
import type { Coming } from './jump/coming'
import { LAND } from './jump/jump.constants'
import { landfall } from './jump/landfall'
import { indexIn, leftAt, type There } from './jump/there'
import { Voyage } from './jump/voyage'
import type { Wheel } from './map/wheel'
import { universeKey, type SaveRecord } from '../save/format'
import { localIndexStorage, type SavePersistence } from '../save/persist'
import type { StartEnv } from '../save/startup'
import { Kind } from '../sim/bodies'
import { Voice } from './dash/answer/voice'
import type { Into } from './dash/dash.constants'
import { Deeds } from './deeds/deeds'
import { RiverLog } from './river/keep/log'
import { Gear } from './gear/gear'
import { GLOVE, GLOVE_PLACE } from './glove/glove.constants'
import type { Act } from './hints/cue'
import { Beacon } from './hints/road/beacon'
import { LINE, LINE_PLACE } from './line/line.constants'
import { ROD, ROD_PLACE } from './rod/rod.constants'
import type { Input } from './flight/input'
import { Flight } from './flight/flight'
import type { Needs } from './flight/needs'
import { facingOf, wetWorldOf } from './globes/facing'
import { WorldMarks } from './grow/worldMarks'
import type { GlobeClient } from './globes/globeClient'
import { Glint } from './glint/glint'
import { sightsOf } from './glint/onWorld'
import { Rift } from './glint/rift'
import { PLACE_S, SLEEP_YEARS } from './keep/keep.constants'
import { logbookOf, type Kept, type Universe } from './keep/logbook'
import { lastPlace, notePlace, noteStars } from './keep/place'
import type { Lore } from './lore/lore'
import { Finds, noFinds, type FindsState } from './hands/finds'
import { wreckWorldOf } from './play/wreckWorld'
import type { StoryState } from './keep/storyState'
import { Moving } from './keep/moving'
import { Waking } from './keep/waking'
import { Rounds } from './rounds/rounds'
import { newPose, type Pose } from './paint/shipPaint'
import { Backdrop } from './play/backdrop'
import { Cabin } from './play/cabin'
import { FlightScene } from './play/flightScene'
import { Near } from './land/near/near'
import { NEAR } from './land/near/near.constants'
import { Landings } from './play/landings'
import type { Loop } from './play/loop'
import { WATCH } from './play/play.constants'
import type { Stage } from './play/stage'
import { StarWatch, systemOf } from './play/starWatch'
import { WorldNews } from './play/worldNews'
import { Scout } from './scan/space/scout'
import { VillageWatch } from './village/villageWatch'
import type { Universe as Sky } from './sky/universe'
import type { SkyView } from './sky/view'
import { Arrival } from './start/arrival'
import type { Burst } from './start/burst'
import type { FlungFrom } from './start/flung/flung'
import type { Castaway } from './start/castaway'
import { MadeSeeker } from './ready/madeSeeker'
import { cradleWorker, type Found } from './start/cradle'
import type { Link } from './start/link'
import { Opening, type Left } from './start/opening'
import { ARRIVE, VIEW, WAKE } from './start/start.constants'
import type { Load } from './station/loads/carry.constants'
import { Founding } from './station/reach/founding'
import { makersAt } from './station/ofPeople'
import { setInto } from './station/ofStar'
import { reachOf } from './suit/offer/reach'
import type { Makers } from './station/yard/yard'
import { starFactsAt, type StarFacts } from './system/starFacts'
import { withCleft } from './yonder/cleftWorld'

export interface JourneyPorts {
  loop: Loop
  stage: Stage
  input: Input
  wheel: Wheel
  link: Link
  sky: Sky
  globes: GlobeClient
  needs: Needs
  lore: Lore
  /* Hears of each act the hints show, once it is done. */
  did: (act: Act) => void
  burst: Burst
  /* The burst is there: where it has the pilot. */
  thrown: () => FlungFrom
  calm: boolean
  universe: Universe
  env: StartEnv
  /* How a new Story finds its first star, when not by the run-up: it is made already, or any young one will do. */
  begins?: { made: { seed: number; cradle: Cradle } | null; early: boolean }
}

/* Her time at one star. */
interface Stay {
  cradle: Cradle
  since: number
  turn(): number | null
  scene: FlightScene
  landings: Landings
  watch: StarWatch
  finds: Finds
  news: WorldNews
  backdrop: Backdrop
}

/* One Story from star to star: from the opening or a save to her worlds, what is kept of it, and what becomes of the worlds meanwhile. */
export class Journey {
  stay: Stay | null = null
  /* Her very first star has it already, for tests and tools. */
  stationFirst = false
  /* What her stars are taken for, and where she is put at the first, for tests and tools. */
  first: { facts(is: StarFacts): StarFacts; put(flight: Flight, w: number, h: number): void } | null = null
  /* He wears the glove from the start, and a burning rock comes soon after he steps out. */
  rockFirst = false
  /* He wears his line from the start. */
  lineFirst = false
  /* And the spark rod with it. */
  rodFirst = false
  /* The people of a star that has a yard. */
  makersOf: (sysId: number) => Makers | null
  readonly voyage: Voyage
  private readonly cabin = new Cabin()
  /* What he wears and what he has done; both outlast a star. */
  private readonly gear = new Gear()
  private readonly deeds = new Deeds()
  private readonly rivers = new RiverLog()
  private readonly belts = new BeltBook()
  private readonly founding: Founding
  private readonly near = new Near(NEAR.first)
  private readonly book: SavePersistence
  private readonly key: string
  private readonly storage = localIndexStorage()
  private noteIn = PLACE_S
  private readIn = 0
  /* The stars she knows as they were last written down. */
  private charted = -1
  private year = 0
  /* Her worlds are being made anew: until that is done nothing here is read again. */
  private moving = false

  constructor(private readonly ports: JourneyPorts) {
    const { universe, env, link } = ports
    this.makersOf = (sysId) => (link.frame === null ? null : makersAt(link.frame, link.seed, sysId))
    this.voyage = new Voyage({
      ...ports,
      here: () => this.stay,
      keep: () => this.keep(),
      part: () => this.part(),
      arrive: (there, view, ship, coming) => this.reach(there, view, ship, coming),
      lost: () => this.adrift(),
    })
    this.founding = new Founding({
      ...ports, gear: this.gear, screen: () => ports.stage.screen, makersOf: (sysId) => this.makersOf(sysId), gives: (cradle) => this.setIn(cradle),
      around: ({ hostId }) => this.voyage.around(hostId), renew: () => this.refresh(),
    })
    this.key = universeKey(universe.seed, universe.options)
    this.book = logbookOf(universe, env, link.client, () => this.kept())
    link.heard = (event) => {
      if (this.stay?.watch.concerns(event) === true) {
        this.readIn = WATCH.readS
      }
    }
    window.addEventListener('blur', () => this.stay?.landings.wake())
    window.addEventListener('pagehide', () => this.leave())
    document.addEventListener('visibilitychange', () => this.leave())
    this.book.bindPageEvents()
  }

  /* The scene a new Story begins with. */
  opening(begun = false): Opening {
    const { link, sky, burst, input, wheel, needs, calm, universe, begins } = this.ports
    const early = !begun && begins?.early === true
    const { ask, close } = cradleWorker(universe.seed, early)
    const made = begun || !begins?.made ? undefined : new MadeSeeker(begins.made, ask)
    const onward = ({ found, view, ship }: Left): void => {
      close()
      this.arrive(found, view, ship)
    }
    return new Opening({ link, universe: sky, burst, input, wheel, needs, calm, ask, made, from: early ? CRADLE.earlyFrom : undefined, begun, thrown: this.ports.thrown, onward })
  }

  /* The scene a kept Story begins with; `shown` is told once there is something to see. */
  waking(record: SaveRecord, shown: () => void): Waking {
    const story = lastPlace(this.storage, this.key, record.savedAt, record.page.story)
    const steps = story === undefined ? null : this.resuming(story, WAKE.lastsS)
    return new Waking(() => {
      if (this.ports.link.age < 0) {
        return
      }
      const step = steps?.next()
      if (step !== undefined && step.done !== true) {
        return
      }
      if (step?.value !== true) {
        this.adrift()
      }
      shown()
    })
  }

  /* Once a frame of the page. */
  step(dt: number): void {
    const { frame, client } = this.ports.link
    this.voyage.step(dt)
    if (this.stay === null || frame === null || this.moving) {
      return
    }
    this.founding.step()
    this.noteIn -= dt
    if (this.noteIn <= 0) {
      this.noteIn = PLACE_S
      this.note()
    }
    const awake = frame.runTo < 0 || frame.worldYear >= frame.runTo
    if (awake && frame.worldYear - this.year > SLEEP_YEARS) {
      this.year = frame.worldYear
      this.refresh()
      client.requestSave()
    }
    if (this.readIn > 0) {
      this.readIn -= dt
      if (this.readIn <= 0) {
        this.refresh()
      }
    }
  }

  private arrive({ facts, cradle, since }: Found, view: SkyView, ship: Castaway): void {
    const { w, h } = this.ports.stage.screen
    const stay = this.settle(facts, cradle, since, null, this.stationFirst ? this.voyage.placed(systemOf(facts), noFinds(wreckWorldOf(systemOf(facts), cradle))) : null)
    this.founding.at(stay)
    this.stay = stay
    const { flight } = stay.scene
    const wet = facts.planets.findIndex((p) => p.slot === cradle.wet)
    const by = flight.system.anchors.find((a) => a.world !== null)?.world ?? flight.system.worlds[Math.max(0, wet)]
    flight.begin(stay.scene.beacon?.starts(by) ?? by, w, h)
    this.first?.put(flight, w, h)
    this.enter(view, ship.pose, ARRIVE.lastsS, ship)
  }

  /* She comes out of a leap, and falls toward the star as she did the first time, with her engine alight. */
  private reach({ facts, cradle, since, turn, finds }: There, view: SkyView, ship: Pose, coming: Coming): void {
    const { w, h } = this.ports.stage.screen
    const stay = this.settle(facts, cradle, since, turn, this.voyage.placed(systemOf(facts), finds))
    landfall(stay.scene.flight, coming.at.way, w, h, this.founding.round(stay))
    this.stay = stay
    this.founding.soon(stay)
    this.enter(view, ship, LAND.lastsS, undefined, coming)
  }

  private keep(): void {
    this.note()
    this.ports.link.client.requestSave()
  }

  /* The ground she knew here is left, and nothing is written down until she is at a star again. */
  private part(): void {
    this.stay?.landings.land.close()
    this.stay = null
    this.founding.soon(null)
  }

  /* She goes on at her star as she was: a step a frame, for the picture stands still meanwhile, and she is there with the last of them. False when that star no longer shines, or has no world left and she cannot leap away: then only what she carries is hers again. */
  private *resuming(story: StoryState, lastsS: number): Generator<void, boolean> {
    const { link, stage, needs, lore } = this.ports
    const { frame, matter } = link
    const { w, h } = stage.screen
    const { cradle, since } = story
    needs.restore(story.needs)
    if (story.lore !== undefined) {
      lore.restore(story.lore)
    }
    this.gear.restore(story.gear)
    this.deeds.restore(story.deeds)
    this.rivers.restore(story.rivers)
    this.belts.restore(story.belts)
    this.voyage.restore(story)
    const index = frame === null ? -1 : indexIn(frame, cradle.hostId)
    if (frame === null || index < 0 || frame.kind[index] !== Kind.Star) {
      return false
    }
    const facts = starFactsAt(frame, link.seed, index, since)
    if (facts.planets.length === 0 && !this.voyage.grown.jump) {
      return false
    }
    const left = leftAt(facts.sysId, { cradle, since, turn: story.turn, finds: story.finds ?? null })
    /* The last picture of her is taken while her old globes stand: settling clears them. */
    yield
    const stay = this.settle(facts, left.cradle, since, left.turn, left.finds)
    yield
    yield* this.founding.steps(stay)
    yield* stay.scene.wakes(stage.screen)
    const { flight } = stay.scene
    if (!flight.restore(story.flight, w, h)) {
      landfall(flight, story.flight.heading, w, h)
    }
    yield* this.founding.wakes(flight.ship)
    this.stay = stay
    const star = Math.max(0, matter.of(cradle.hostId))
    const pose = { ...newPose(), x: w / 2, y: h / 2, heading: story.flight.heading, len: WAKE.length }
    this.enter({ u: matter.u(star), v: matter.v(star), box: this.wide }, pose, lastsS)
    return true
  }

  /* The same at once, for tests and tools. */
  resume(story: StoryState, lastsS: number): boolean {
    const steps = this.resuming(story, lastsS)
    let step = steps.next()
    while (step.done !== true) {
      step = steps.next()
    }
    return step.value
  }

  /* How many cells the universe is wide in the last picture before she falls toward her star. */
  private get wide(): number {
    return this.ports.stage.screen.w * VIEW.whole * VIEW.nearer
  }

  private settle(is: StarFacts, cradle: Cradle, since: number, turn: number | null, found: FindsState | null): Stay {
    const facts = this.first?.facts(is) ?? is
    const { link, globes, input, needs, lore } = this.ports
    const system = systemOf(facts)
    globes.open(system, facingOf(system, cradle.wet, since, turn))
    const finds = new Finds(withCleft(found ?? noFinds(wreckWorldOf(system, cradle)), system, since), lore)
    this.gear.suit.at(link.seed, reachOf(system, cradle, finds.place))
    const scene = new FlightScene(new Flight(system, needs), this.cabin, globes, input, since, () => undefined)
    scene.flight.whole.cut = this.ports.calm ? this.ports.loop.cut : null
    const watch = new StarWatch(() => link.frame, link.seed, facts, since)
    const news = new WorldNews(() => link.frame, watch, new VillageWatch(link.client, link.seed))
    scene.scout = new Scout(scene.flight, input, finds)
    scene.rounds = new Rounds(scene.flight, finds, news, globes, this.ports.calm)
    scene.marks = new WorldMarks(scene.flight, globes, finds, since)
    const signs = { flight: scene.flight, globes, finds, since, calm: this.ports.calm }
    scene.glint = new Glint(signs)
    scene.rift = new Rift(signs)
    scene.voice = new Voice(scene.flight, input, finds, scene.dash.chart, this.ports.calm)
    scene.beacon = new Beacon(scene.flight, lore, this.ports.calm, sightsOf(signs, scene.dash.chart))
    const landings = new Landings({
      scene, flight: scene.flight, globes, input, near: this.near, since, calm: this.ports.calm, finds, gear: this.gear, deeds: this.deeds, rivers: this.rivers, did: this.ports.did, leaps: () => this.voyage.grown.jump,
      news: (slot, moon) => news.of(slot, moon),
      sow: (sysId, slot, cell) => link.client.command({ type: 'act', kind: 'seed', sysId, slot, cell, strength: 1 }),
      runTo: (year, world, rate) => (year === null ? link.tempo.rest() : link.tempo.sleep(year, world, rate)),
      renew: () => this.refresh(),
      post: null,
      belt: BeltPost.at({ scene, input, calm: this.ports.calm, gear: this.gear, book: this.belts, did: this.ports.did }),
    })
    if (this.rockFirst) {
      this.gear.wear(GLOVE, GLOVE_PLACE)
      landings.land.danger.dues.soon = true
    }
    const worn = [[this.lineFirst, LINE, LINE_PLACE], [this.rodFirst, ROD, ROD_PLACE]] as const
    worn.filter(([first]) => first).forEach(([, tool, place]) => this.gear.wear(tool, place))
    const wet = wetWorldOf(system, cradle.wet)
    return { cradle, since, turn: () => (wet === undefined ? null : globes.turnOf(wet.id)), scene, landings, watch, finds, news, backdrop: new Backdrop() }
  }

  private setIn(cradle: Cradle): (load: Load) => readonly Into[] {
    return (load) => {
      const into = setInto(load, this.ports.needs, { learn: () => this.voyage.learn(cradle.hostId, cradle.sysId), hear: () => this.voyage.hear(cradle.hostId) })
      this.keep()
      return into
    }
  }

  /* `castaway`: she comes without an engine, and lights it herself once she is there. `coming`: she comes out of a leap. */
  private enter(view: SkyView, pose: Pose, lastsS: number, castaway?: Castaway, coming?: Coming): void {
    const { link, sky, input, calm, loop } = this.ports
    const { stay } = this
    if (stay === null) {
      return
    }
    link.tempo.rest()
    link.watching = false
    this.year = link.frame?.worldYear ?? 0
    const starId = stay.cradle.hostId
    const star = Math.max(0, link.matter.of(starId))
    const place = { u: link.matter.u(star), v: link.matter.v(star) }
    const free = (): void => loop.go(stay.landings)
    const done = castaway === undefined ? free : (): void => loop.go(new Kindle({ flight: stay.scene, input, spark: castaway.spark, calm, lit: () => this.ports.did('light'), done: free }))
    loop.go(new Arrival({ flight: stay.scene, universe: sky, backdrop: stay.backdrop, input, starId, star: place, calm, lastsS, castaway, coming, fade: calm && coming !== undefined ? this.voyage.fade : undefined, done }, view, pose))
    link.client.setAutosave(this.book.autosaveMs)
    link.client.requestSave()
  }

  /* Her star is gone: the light of the universe again, until another one is found. */
  private adrift(): void {
    const { link, loop } = this.ports
    this.stay = null
    link.client.setAutosave(0)
    link.watching = true
    loop.go(this.opening(true))
  }

  /* Reads her star again, and shows what has become of its worlds. */
  private refresh(): void {
    const { stay } = this
    if (stay === null || this.moving || stay.landings.asleep) {
      return
    }
    const { watch, scene, landings } = stay
    if (!landings.founded && !landings.down) {
      this.founding.at(stay)
    }
    const { system } = scene.flight
    watch.look()
    const how = watch.against(system.facts)
    if (how === 'same') {
      return
    }
    if (how === 'changed') {
      system.facts = watch.facts
      for (const world of system.worlds) {
        if (world.moon < 0) {
          world.cls = watch.facts.planets[world.planet].state.cls
        }
      }
      this.ports.globes.renew(system)
    } else if (!landings.down && !landings.out) {
      this.moveOn(stay)
    }
  }

  /* Her worlds are others now, or her star is out. The land is left first: every plate in it is in her hold before she is written down. It goes a step a frame, as a kept game wakes, and her last picture stands meanwhile. */
  private moveOn(stay: Stay): void {
    const { loop } = this.ports
    const { landings } = stay
    landings.land.close()
    this.founding.soon(null)
    const steps = this.resuming(this.storyOf(stay), 0)
    const go = (): void => {
      const { done, value } = steps.next()
      this.moving = done !== true
      if (done === true && !value) {
        this.adrift()
      }
    }
    go()
    if (this.moving) {
      loop.go(new Moving(loop.now === landings ? landings : null, go))
    }
  }

  private storyOf(stay: Stay): StoryState {
    return { ...this.placeOf(stay), chart: this.voyage.chart.state }
  }

  /* All but the stars she knows. What is still in his hands or not yet welded is hers again after a pause. */
  private placeOf({ cradle, since, turn, scene, landings, finds }: Stay): StoryState {
    const { state, grown } = this.ports.needs
    const { plates, pieces } = landings.land.works.hands
    const needs = { ...state, hold: plates, grown: { ...grown.state, pieces } }
    return { cradle, since, turn: turn(), flight: scene.flight.state, needs, finds: finds.state, lore: this.ports.lore.state, grown: { ...this.voyage.grown }, gear: this.gear.state, deeds: this.deeds.state, rivers: this.rivers.state, belts: this.belts.state }
  }

  private kept(): Kept | null {
    const { stay } = this
    const { frame } = this.ports.link
    const index = stay === null || frame === null ? -1 : indexIn(frame, stay.cradle.hostId)
    if (stay === null || frame === null || index < 0) {
      return null
    }
    return { story: this.storyOf(stay), view: { x: frame.x[index], y: frame.y[index], zoom: this.wide / (frame.period || 1) } }
  }

  /* The page goes out of sight, and no frame of it will call the years off: he wakes before anything is kept. */
  private leave(): void {
    this.stay?.landings.wake()
    this.voyage.finish()
    this.note()
  }

  /* A write that fails costs neither the frame nor the save, and is tried again the next time. */
  private note(): void {
    const { stay, storage, key } = this
    if (stay === null) {
      return
    }
    const { chart } = this.voyage
    try {
      if (chart.changes !== this.charted) {
        noteStars(storage, { key, chart: chart.state })
        this.charted = chart.changes
      }
      notePlace(storage, { key, at: Date.now(), story: this.placeOf(stay) })
    } catch {
      return
    }
  }
}
