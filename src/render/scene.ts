import { ART_SCALE } from '../config'
import { starLight, systemOfStar, type SystemSpec } from '../systems'
import { Starfield } from './background'
import { Bloom } from './bloom'
import { CloudLayer, type NebulaeLevel } from './cloudLayer'
import { closeAlpha } from './closeup'
import { drawCloseScene } from './closeScene'
import { MapHoles } from './sceneHoles'
import { drawSelfSky, holeBends, prepareSelf } from './closeSelfDraw'
import { DarkMatterLayer, DustLayer } from './dust'
import { Effects } from './effects'
import { LINGER_AT } from './linger.constants'
import { drawRipStreaks, drawTwinkle, type StreakStats } from './finaleLook'
import { GalaxyBorders } from './galaxyBorders'
import { drawGalaxyHint } from './galaxyHint'
import { Framebuffer } from './framebuffer'
import { C } from './palette'
import { drawPlanetMarks } from './planetMarks'
import type { SystemVisibility } from './planets'
import { addStarDiscs } from './sceneTags'
import { stepBallTable } from './ballTable'
import { TABLE_LINES_AHEAD } from './closeStar.constants'
import { drawWorldsOver, markWorldsOver, starBehind } from './frontWorlds'
import type { SceneTags } from './systemTag'
import { systemViewAlpha, type Camera } from './camera'
import { farZoomOf, galaxyBorderFade, otherStarDim, starLodAlpha } from './sceneMath'
import { drawBodies, hostStarsOf } from './sceneBodies'
import { stepStarTime } from './starTime'
import { GalaxyForms } from './galaxyFormDraw'
import { MemberYield } from './memberYield'
import { SwarmStars } from './swarmStars'
import { FarZoomEase } from './farZoomEase'
import { drawHover, drawRide, drawSelected } from './sceneOverlays'
import { drawFirstLight, drawWaiting } from './sceneOpening'
import { drawGhzRing } from './ghzRing'
import { beginDiscs } from './birthDisc/discDraw'
import { fillDiscs } from './birthDisc/discBook'
import { fillLoneDiscs } from './birthDisc/loneBook'
import { fillWears } from './worldWear/wearBook'
import { collectSystems, drawSystemBacks, drawSystemFronts, SYSTEM_DRAW_CAP } from './sceneSystems'
import { drawHomeRings } from './sceneSwarms'
import { drawSystemTraffic } from './sceneTraffic'
import type { BodyMarker, SceneState, SystemRoster } from './sceneState'
import type { BodyView } from './view'
import { CivGlass } from './glass/civGlass'
import { gasKept, glowKept, StepBack } from './glass/stepBack'

export type { BodyMarker, SceneState } from './sceneState'
export {
  blackHoleRadiusPx,
  BLACK_HOLE_CAP_PX,
  clampedRadiusPx,
  farZoomOf,
  FAR_BAND_RATIO,
  FAR_BRIGHT_MASS,
  FAR_SPACING_PX,
  focusDimFor,
  galaxyBorderFade,
  isBrightStar,
  markerPx,
  markerReachPx,
  otherStarDim,
  starLodAlpha,
  systemCollectRadiusPx,
} from './sceneMath'
export { SYSTEM_DRAW_CAP } from './sceneSystems'

const BLOOM_FACTOR = 4
const NEBULA_THIN_IN_SYSTEM = 0.8
const GRAIN_RATE = 24
const EMPTY_SPEC: SystemSpec = { designation: '', planets: [], belts: [] }

export class SceneRenderer {
  readonly fb: Framebuffer
  readonly bloom: Bloom
  readonly effects: Effects
  readonly clouds = new CloudLayer()
  cloudLevel: NebulaeLevel = 'normal'
  private readonly starfield: Starfield
  private readonly dust: DustLayer
  private readonly rockyDust: DustLayer
  private readonly darkMatter: DarkMatterLayer
  readonly borders = new GalaxyBorders()
  private readonly anchorOf = (uid: number) => this.borders.anchorOf(uid)
  private readonly edgeOf = (uid: number) => this.borders.edgeOf(uid)
  readonly forms = new GalaxyForms()
  private readonly yields = new MemberYield()
  /* The dead stars and lost worlds the last draw left to a galaxy's paint. */
  readonly hidden = new Set<number>()
  private readonly swarms: SwarmStars
  private readonly farZoom = new FarZoomEase()
  readonly holes = new MapHoles()
  readonly glass = new CivGlass()
  private readonly stepBack = new StepBack()
  /* How much of the soft gas the last scene leaves (the civilisations view steps the art back). */
  gas = 1
  civMs = 0
  /* The pixels of plates the last draw wrote and how many swarms they stand round, for the budget test. */
  platePixels = 0
  plateCount = 0
  /* In-system craft pixels written last frame (LB-133 step 6). */
  craftDots = 0
  private readonly worldSeed: number
  resolveSystem: (sysId: number) => SystemSpec = (sysId) => systemOfStar(this.worldSeed, sysId)
  nameSystem: ((sysId: number, starId: number) => SystemSpec) | null = null
  private readonly roster: SystemRoster = { slots: [], count: 0 }
  readonly systemVisibility: SystemVisibility = { systemVisible: false, habitableVisible: false, lavaVisible: false }
  /* The worlds to name and what their tags keep off, from the last draw. */
  readonly tags: SceneTags = { names: [], discs: [] }

  constructor(width: number, height: number, seed: number) {
    this.fb = new Framebuffer(width, height)
    this.bloom = new Bloom(BLOOM_FACTOR)
    this.effects = new Effects()
    this.starfield = new Starfield(seed)
    this.dust = new DustLayer()
    this.rockyDust = new DustLayer(true)
    this.darkMatter = new DarkMatterLayer()
    this.worldSeed = seed
    this.swarms = new SwarmStars(seed)
    for (let k = 0; k < SYSTEM_DRAW_CAP; k++) {
      this.roster.slots.push({ index: 0, id: 0, sysId: 0, wx: 0, wy: 0, sx: 0, sy: 0, dist: 0, radius: 0, base: 1, spec: EMPTY_SPEC, full: EMPTY_SPEC, light: starLight(0), mass: 0, pair: null })
    }
  }

  resize(width: number, height: number): void {
    this.fb.resize(width, height)
  }

  get plates(): ReadonlyMap<number, BodyMarker> {
    return this.swarms.drawn
  }

  activeClouds(): CloudLayer | null {
    return this.cloudLevel === 'off' ? null : this.clouds
  }

  private drawDust(view: BodyView, camera: Camera, clouds: CloudLayer | null): void {
    this.dust.draw(this.fb, view, camera, undefined, clouds)
    this.rockyDust.draw(this.fb, view, camera, undefined, clouds)
  }

  draw(view: BodyView, camera: Camera, state: SceneState): StreakStats | null {
    const { fb } = this
    stepStarTime(state.systemTime, state.realTime)
    fb.clear(C.void)
    const clouds = this.activeClouds()
    if (clouds !== null) {
      clouds.ensure(fb.width, fb.height)
      clouds.clear()
      clouds.setLevel(this.cloudLevel)
      clouds.setThreads(state.darkAges === true, state.realTime)
    }
    const lens = state.close?.self
    if (holeBends(lens)) {
      prepareSelf(lens)
    }
    this.starfield.draw(fb, camera, state.realTime, holeBends(lens) ? lens.rigs.hole : undefined)
    if (lens !== undefined) {
      drawSelfSky(fb, lens)
    }
    if (state.singularity !== undefined) {
      drawWaiting(fb, state.singularity)
    }
    if (state.showDarkMatter) {
      this.darkMatter.draw(fb, view, camera, state.halos)
    }
    const bang = state.opening
    /* Gas drawn as dots (Nebulae off) lies under the plasma and comes into view as that clears. */
    const dotsUnder = bang !== undefined && clouds === null
    if (dotsUnder) {
      this.drawDust(view, camera, clouds)
    }
    bang?.show.under(fb, bang.view, bang.age, bang.calm)
    const alpha = systemViewAlpha(camera.zoom * ART_SCALE)
    const close = lens === undefined ? closeAlpha(camera.zoom) : lens.fade
    fillDiscs(view, state.simTime, this.worldSeed)
    fillLoneDiscs(view, state.simTime, this.worldSeed, camera.period)
    beginDiscs()
    collectSystems(this.roster, view, camera, alpha, this.resolveSystem, this.worldSeed, this.systemVisibility)
    fillWears(view, state.simTime, this.worldSeed, this.roster, state.realTime)
    drawSystemBacks(fb, this.roster, view, camera, state, alpha * close, this.worldSeed)
    if (!dotsUnder) {
      this.drawDust(view, camera, clouds)
    }
    const starAlpha = starLodAlpha(camera.zoom, this.farZoom.of(farZoomOf(state.galaxies), state.realTime))
    this.forms.update(state.galaxies, state.realTime)
    this.forms.draw(fb, camera, 1, 1 - alpha, clouds, state.redshift, this.edgeOf)
    this.borders.show(camera, galaxyBorderFade(alpha) * (state.borderFade ?? 1), starAlpha)
    if (state.ghz !== undefined) {
      drawGhzRing(fb, camera, state.ghz, galaxyBorderFade(alpha) * (state.borderFade ?? 1))
    }
    const civ = state.civ
    this.civMs = 0
    this.effects.update(state.realTime, state.simTime, state.paused)
    const nebulae = (): void => this.effects.drawUnder(fb, camera, state.realTime, { clouds, view, galaxies: state.galaxies ?? [], anchorOf: this.anchorOf, stars: starAlpha, linger: LINGER_AT[this.cloudLevel] })
    if (civ === undefined) {
      nebulae()
    } else {
      this.stepBack.begin(fb)
      this.stepBack.keepDrawn(fb, nebulae)
      this.civTimed(() => this.glass.under(fb, civ, this.stepBack.covered))
    }
    this.swarms.begin(civ, alpha)
    this.swarms.drawSystems(fb, view, this.roster, camera, state, alpha)
    this.tags.names.length = 0
    this.tags.discs.length = 0
    markWorldsOver(this.roster, view, camera, state, this.worldSeed, this.swarms.drawn)
    drawSystemFronts(fb, this.roster, camera, state, alpha, close, this.nameSystem, this.systemVisibility, this.tags)
    if (this.tags.discs.length > 0) {
      addStarDiscs(this.tags, view, this.worldSeed, this.roster, camera, state.systemTime ?? 0, this.swarms.drawn)
    }
    drawHomeRings(fb, this.roster, camera, state, alpha)
    this.holes.begin()
    this.yields.begin(this.forms.shares, state, camera, this.forms.areas)
    const aside = civ?.view === true ? 0 : galaxyBorderFade(alpha) * (state.borderFade ?? 1)
    const standBack = (id: number): number => aside * this.borders.standBack(id)
    const bodies = (only?: readonly number[]): void => drawBodies(fb, view, camera, state, otherStarDim(alpha), alpha, starAlpha, this.worldSeed, standBack, this.holes, this.yields, this.swarms, this.hidden, only)
    if (state.close !== undefined) {
      if (state.galaxies !== undefined) {
        drawGalaxyHint(fb, state.galaxies, camera, 1 - close, clouds)
      }
      if (state.close.self === undefined) {
        bodies(hostStarsOf(state.close))
      }
      drawCloseScene(fb, state.close, close, clouds, this.swarms.closeLook(state.close.starId), starBehind(this.roster, state.close.starId))
    }
    bodies()
    drawWorldsOver(fb, this.roster, camera, state, alpha)
    drawHomeRings(fb, this.roster, camera, state, alpha, true)
    this.craftDots = drawSystemTraffic(fb, state, { roster: this.roster, camera, view, seed: this.worldSeed, alpha: (civ?.craftAlpha ?? 0) * (lens?.fade ?? 1) })
    this.gas = civ === undefined ? 1 : gasKept(civ.glass.dim)
    if (civ !== undefined && civ.glass.dim < 1) {
      this.forms.drawMotes(fb)
      this.civTimed(() => {
        this.glass.keep(this.stepBack, civ, camera, this.swarms.drawn)
        this.stepBack.keepNeutronStars(view, camera)
        this.stepBack.apply(fb, civ.glass.dim)
      })
    }
    this.holes.flush(fb, state.realTime, MapHoles.capLeft(state.close), camera.lift)
    const streaks = state.streaks === undefined ? null : drawRipStreaks(fb, view, camera, state.streaks)
    if (state.twinkle !== undefined) {
      drawTwinkle(fb, view, camera, state.twinkle)
    }
    if (state.planetMarks !== undefined) {
      drawPlanetMarks(fb, view, camera, state.planetMarks, 1 - alpha, { realTime: state.realTime, hiddenId: state.focusStarId, highlight: state.planetHighlight === true })
    }
    this.forms.drawMotes(fb)
    const grain = Math.floor(state.realTime * GRAIN_RATE)
    if (state.firstLight !== undefined) {
      drawFirstLight(fb, camera, state.firstLight, clouds, grain)
    }
    this.effects.draw(fb, camera, state.realTime, 1 - NEBULA_THIN_IN_SYSTEM * alpha, clouds)
    if (civ !== undefined) {
      this.civTimed(() => this.glass.over(fb, civ))
    }
    const ownClose = state.close?.self !== undefined
    if (state.hover && !ownClose) {
      drawHover(fb, this.swarms.around(state.hover, camera), camera, close)
    }
    if (state.selected && !ownClose) {
      drawSelected(fb, this.swarms.around(state.selected, camera), camera, state.realTime, close)
    }
    if (state.ride && !ownClose) {
      drawRide(fb, this.swarms.around(state.ride, camera), camera, close)
    }
    if (clouds !== null) {
      clouds.finish()
      bang?.show.soft(clouds)
    }
    this.platePixels = this.swarms.pixels
    this.plateCount = this.swarms.count
    this.holes.pump()
    stepBallTable(TABLE_LINES_AHEAD)
    this.bloom.process(fb, civ === undefined ? 1 : glowKept(civ.glass.dim))
    return streaks
  }

  private civTimed(draw: () => void): void {
    const begin = performance.now()
    draw()
    this.civMs += performance.now() - begin
  }
}
