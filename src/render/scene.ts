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
import { drawSystemBack, type SystemVisibility } from './planets'
import { addStarDiscs } from './sceneTags'
import { stepBallTable } from './ballTable'
import { TABLE_LINES_AHEAD } from './closeStar.constants'
import { drawWorldsOver, markWorldsOver } from './frontWorlds'
import { starDiscs } from './starDisc'
import type { SceneTags } from './systemTag'
import { systemViewAlpha, type Camera } from './camera'
import { focusDimFor, farZoomOf, galaxyBorderFade, otherStarDim, starLodAlpha } from './sceneMath'
import { drawBodies } from './sceneBodies'
import { stepStarTime } from './starTime'
import { GalaxyForms } from './galaxyFormDraw'
import { MemberYield } from './memberYield'
import { SwarmStars } from './swarmStars'
import { FarZoomEase } from './farZoomEase'
import { drawHover, drawRide, drawSelected, drawSingularity } from './sceneOverlays'
import { drawBangFlash, drawFirstLight, drawHotFallback } from './sceneOpening'
import { drawGhzRing } from './ghzRing'
import { collectSystems, drawSystemFronts, SYSTEM_DRAW_CAP } from './sceneSystems'
import { drawHomeRings } from './sceneSwarms'
import { drawSystemTraffic, drawTrafficOver } from './sceneTraffic'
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
  memberTintOf,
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
  private readonly tintMarks: number[] = []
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

  draw(view: BodyView, camera: Camera, state: SceneState): StreakStats | null {
    const { fb } = this
    stepStarTime(state.systemTime, state.realTime)
    fb.clear(C.void)
    this.tintMarks.length = 0
    const glowOrigin = { x: camera.worldToScreenX(0), y: camera.worldToScreenY(0) }
    const clouds = this.activeClouds()
    if (clouds !== null) {
      clouds.ensure(fb.width, fb.height)
      clouds.clear()
      clouds.setLevel(this.cloudLevel)
      clouds.setThreads(state.darkAges === true, state.realTime)
      if (state.opening !== undefined) {
        clouds.setBackdrop(state.opening, glowOrigin)
      }
    }
    const lens = state.close?.self
    if (holeBends(lens)) {
      prepareSelf(lens)
    }
    this.starfield.draw(fb, camera, state.realTime, holeBends(lens) ? lens.rigs.hole : undefined)
    if (lens !== undefined) {
      drawSelfSky(fb, lens)
    }
    if (state.epoch === 'singularity') {
      drawSingularity(fb, camera, state.realTime, state.singularity)
    }
    if (state.showDarkMatter) {
      this.darkMatter.draw(fb, view, camera, state.halos)
    }
    const alpha = systemViewAlpha(camera.zoom * ART_SCALE)
    const close = lens === undefined ? closeAlpha(camera.zoom) : lens.fade
    collectSystems(this.roster, view, camera, alpha, this.resolveSystem, this.worldSeed, this.systemVisibility)
    for (let k = 0; k < this.roster.count; k++) {
      const sys = this.roster.slots[k]
      drawSystemBack(fb, sys.sx, sys.sy, camera.zoom, sys.spec, sys.light, state.systemTime ?? 0, sys.sysId, alpha * close * focusDimFor(sys.id, state.focusStarId), sys.pair, sys.forming ?? null, sys.full, sys.pair === null ? undefined : starDiscs(view, sys.index, camera.zoom, this.worldSeed, sys.pair))
    }
    this.dust.draw(fb, view, camera, undefined, clouds)
    this.rockyDust.draw(fb, view, camera, undefined, clouds)
    const starAlpha = starLodAlpha(camera.zoom, this.farZoom.of(farZoomOf(state.galaxies), state.realTime))
    this.forms.update(state.galaxies, state.realTime)
    this.forms.draw(fb, camera, 1, 1 - alpha, clouds, state.redshift)
    this.borders.draw(fb, camera, galaxyBorderFade(alpha) * (state.borderFade ?? 1), starAlpha)
    if (state.ghz !== undefined) {
      drawGhzRing(fb, camera, state.ghz, galaxyBorderFade(alpha) * (state.borderFade ?? 1))
    }
    const civ = state.civ
    this.civMs = 0
    this.effects.update(state.realTime, state.simTime)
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
    this.craftDots = civ === undefined ? 0 : drawSystemTraffic(fb, this.roster, camera, state, civ.craftAlpha * close)
    if (state.close !== undefined) {
      if (state.galaxies !== undefined) {
        drawGalaxyHint(fb, state.galaxies, camera, 1 - close, clouds)
      }
      drawCloseScene(fb, state.close, close, clouds, this.swarms.closeLook(state.close.starId))
    }
    this.holes.begin()
    this.yields.begin(this.forms.shares, state, camera, this.forms.areas)
    drawBodies(fb, view, camera, state, otherStarDim(alpha), alpha, starAlpha, this.worldSeed, this.tintMarks, this.holes, this.yields, this.swarms, this.hidden)
    drawWorldsOver(fb, this.roster, camera, state, alpha)
    drawHomeRings(fb, this.roster, camera, state, alpha, true)
    drawTrafficOver(fb, this.roster, camera, state, (civ?.craftAlpha ?? 0) * close)
    this.gas = civ === undefined ? 1 : gasKept(civ.glass.dim)
    if (civ !== undefined && civ.glass.dim < 1) {
      this.civTimed(() => {
        this.glass.keep(this.stepBack, civ, camera, this.swarms.drawn)
        this.stepBack.keepNeutronStars(view, camera)
        this.stepBack.apply(fb, civ.glass.dim)
      })
    }
    this.holes.flush(fb, state.realTime, MapHoles.capLeft(state.close))
    const streaks = state.streaks === undefined ? null : drawRipStreaks(fb, view, camera, state.streaks)
    if (state.twinkle !== undefined) {
      drawTwinkle(fb, view, camera, state.twinkle)
    }
    if (state.planetMarks !== undefined) {
      drawPlanetMarks(fb, view, camera, state.planetMarks, 1 - alpha, { realTime: state.realTime, hiddenId: state.focusStarId, highlight: state.planetHighlight === true })
    }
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
    } else if (state.opening !== undefined) {
      drawHotFallback(fb, state.opening, grain, glowOrigin)
      drawBangFlash(fb, state.opening.bangFlash, grain, glowOrigin)
    }
    this.platePixels = this.swarms.pixels
    this.plateCount = this.swarms.count
    this.holes.pump()
    stepBallTable(TABLE_LINES_AHEAD)
    this.bloom.process(fb, civ === undefined ? 1 : glowKept(civ.glass.dim))
    for (let k = 0; k < this.tintMarks.length && civ?.view !== true; k += 2) {
      fb.set(this.tintMarks[k], this.tintMarks[k + 1], C.ice)
    }
    return streaks
  }

  private civTimed(draw: () => void): void {
    const begin = performance.now()
    draw()
    this.civMs += performance.now() - begin
  }
}
