import { ART_SCALE } from '../config'
import type { CloseBody } from '../render/closeup'
import type { CloseGlobe } from '../render/closeGlobe'
import type { CloseScene } from '../render/closeScene'
import type { BakeLine } from '../render/closer/bake/line'
import type { TownGuide } from '../render/closer/bake/guide'
import { frameFor, sameFrame, type CloserFrame, type CloserView, type PlacedFrame } from '../render/closer/frame'
import { inkOf, NO_INK } from '../render/closer/light/ink'
import type { TownScene } from '../render/closer/scene/townScene'
import { FAMILY, VIEW_H, VIEW_W, type CloserCity } from '../render/closer/types'
import type { Projected } from '../render/worldMarks'
import { siteOf } from '../render/worldSite'
import type { WorldMap } from '../render/worldMap'
import type { CityCardView } from '../ui/cityRow'
import { CityOverlay } from '../render/cityOverlay'
import { LotWay } from '../render/way/lotWay'
import { cityWarOf } from './citySurfaceWar'
import { GlobeFace } from './citySurfaceFace'
import { CityLook } from './cityLook'
import { CityNear } from './cityNear'
import { CitySky, type SkyOver } from './citySky'
import { CityRecords, type CityNow } from './cityRecord'
import { CityScenes } from './cityScenes'
import { cloudsAt } from '../render/closer/life/townLife'
import { reducedMotion } from '../ui/motion'
import { AHEAD_EVERY_MS, AHEAD_FROM, DEEP_ROOMS, IMAGE_IN_MS, SURFACE_GLIDE_MS } from './citySurface.constants'
import { cityPose, depthAfter, entersSurface, glideDepth, isSurface, middleTown, townUnder, turnDrift, yearOn, type TownSpot } from './citySurfaceRules'
import { landKeyOfRow } from './worldLands'
import type { WorldViews } from './worldViews'
import type { WorldPlace } from './worldWatch'

/* What the surface level reads of the close-up that owns it: the body grown past Z0, whether the camera rides it, the scene last drawn, and the one turn of the view it may hold still. */
export interface CityClose {
  subject(): CloseBody | null
  inLock(): boolean
  readonly shown: CloseScene | null
  holdTurn(rad: number): void
}

export interface CitySurfaceDeps {
  seed: number
  camera: { readonly zoom: number; readonly maxZoom: number }
  views: Pick<WorldViews, 'mapOf' | 'detailOf' | 'snapshotsOf' | 'lookBack' | 'watch' | 'currentView' | 'faceGoal' | 'war' | 'civYear'>
  placeOf(starId: number, slot: number): WorldPlace
  running(): boolean
  /* The way to the baker of towns; a thread of its own when left out. */
  line?(): BakeLine
  /* The element the picture is laid after (the game canvas), and the view in CSS pixels. */
  mount(): Element
  viewport(): CloserView
}

interface Here {
  place: WorldPlace
  key: string
  map: WorldMap
  globe: CloseGlobe | null
  over: SkyOver | null
}

const TAU = Math.PI * 2

function withoutSite(rec: CloserCity): Partial<CloserCity> {
  const out: Partial<CloserCity> = { ...rec }
  delete out.site
  return out
}
const COST_SAMPLES = 240

/* A spot of the core, in its pixels. */
type Spot = Readonly<Pick<TownGuide, 'cx' | 'cy'>>

/* Where a town's middle is taken to be while no plan of it is known. */
const NO_PLAN: Spot = { cx: VIEW_W / 2, cy: VIEW_H / 2 }

/* The place of a picture baked for another size of the window: the town where the picture wanted now would have it, so nothing jumps while a window is dragged. */
export function placedOn(wanted: PlacedFrame, frame: CloserFrame): PlacedFrame {
  const { scale } = wanted
  return sameFrame(wanted.frame, frame) ? wanted : { frame, scale, left: wanted.left + (wanted.frame.ox - frame.ox) * scale, top: wanted.top + (wanted.frame.oy - frame.oy) * scale }
}

/* The surface level (LB-133 step 5, design section 4): past the globe's closest stop, the wheel goes on into the town under the pointer of the watched home world, and the Closer renderer draws it from the world's own state as it stands, growing as the clock runs. The depth (0 the globe, 1 the city) is a second scalar past the camera's zoom: the camera rests at the globe's closest stop and is never moved here. It is reached only through CloseUp (the wheel, Esc, Backspace, a click) and is its one writer. While a city is shown the view is held still on the globe, so leaving puts the town back where it was entered. */
export class CitySurface {
  private close: CityClose | null = null
  private view: CityOverlay | null = null
  private readonly look: CityLook
  private readonly way = new LotWay()
  private readonly records = new CityRecords()
  private readonly face = new GlobeFace()
  private readonly scenes: CityScenes
  private readonly sky = new CitySky()
  private readonly near = new CityNear()
  private aheadAt = -Infinity
  /* How far the picture has come in since it was first there, 0 to 1. */
  private shownIn = 0
  private readonly costs: number[] = []
  private readonly at: Projected = { x: 0, y: 0, front: false, lit: 0 }
  private spots: TownSpot[] = []
  private depthNow = 0
  private goal: number | null = null
  private region = -1
  private placeKey = ''
  private entryTurns = Number.NaN
  private anchor = { x: 0, y: 0 }
  private anim = 0
  private lastWall = Number.NaN
  private now: CityNow | null = null
  /* The scene on screen, which stays until the next one of this city has a picture. */
  private held: TownScene | null = null
  /* The middle of the town in the picture held: land made anew keeps it until its own picture is there. */
  private middle: Spot = NO_PLAN

  constructor(private readonly d: CitySurfaceDeps) {
    this.look = new CityLook(d.seed)
    this.scenes = new CityScenes(d.line)
  }

  bind(close: CityClose): void {
    this.close = close
  }

  get depth(): number {
    return this.depthNow
  }

  get active(): boolean {
    return this.region >= 0
  }

  /* The wheel: past the globe's closest stop a wheel-in over a town goes into it; inside, the wheel moves the depth, and out to 0 gives the wheel back to the globe. Past the whole city one more notch goes near its streets. */
  wheel(ax: number, ay: number, factor: number): boolean {
    if (!this.active) {
      const town = factor > 1 ? townUnder(this.spots, ax, ay) : null
      if (town === null || !entersSurface(factor, this.d.camera.zoom, this.d.camera.maxZoom, town.region)) {
        return false
      }
      this.begin(town)
    }
    if (this.near.wheel(ax * ART_SCALE, ay * ART_SCALE, factor, this.depthNow >= 1)) {
      return true
    }
    this.goal = null
    this.depthNow = depthAfter(this.depthNow, factor)
    if (this.depthNow <= 0) {
      this.end()
    }
    return true
  }

  /* A click: inside a city it does nothing else; on the Cities view of the globe a click on a town glides into it. */
  click(ax: number, ay: number): boolean {
    if (this.active) {
      return true
    }
    const town = this.d.views.currentView === 'cities' ? townUnder(this.spots, ax, ay) : null
    if (town === null) {
      return false
    }
    this.begin(town)
    this.goal = 1
    return true
  }

  /* Esc and Backspace: one level back, a glide out to the globe. */
  leave(): boolean {
    if (!this.active) {
      return false
    }
    this.goal = 0
    this.near.goOut()
    return true
  }

  private begin(town: TownSpot): void {
    this.face.cancel()
    this.region = town.region
    this.held = null
    this.middle = NO_PLAN
    this.anchor = { x: town.x * ART_SCALE, y: town.y * ART_SCALE }
    this.entryTurns = Number.NaN
    this.shownIn = 0
    this.sky.reset()
    this.records.clear()
    const here = this.here()
    this.placeKey = here?.key ?? ''
    if (here !== null && this.d.views.snapshotsOf(here.map.rec) === null) {
      this.d.views.lookBack(here.map.rec)
    }
  }

  private end(): void {
    this.depthNow = 0
    this.goal = null
    this.near.reset()
    this.region = -1
    this.now = null
    this.held = null
    this.middle = NO_PLAN
    this.records.clear()
    this.view?.hide()
  }

  /* The watched home world in the close-up, ridden by the camera, with its map. */
  private here(): Here | null {
    const close = this.close
    const body = close?.subject() ?? null
    if (close === null || body === null || body.planetIndex === null || body.moonIndex !== null || body.comet !== undefined || !close.inLock()) {
      return null
    }
    const place = this.d.placeOf(body.starId, body.planetIndex)
    const map = this.d.views.mapOf(place)
    if (map === null) {
      return null
    }
    const scene = close.shown
    const actor = scene === null || scene.starId !== body.starId ? undefined : scene.actors.find((a) => a.planetIndex === body.planetIndex && a.moonIndex === null && a.rig !== null)
    const rig = actor?.rig ?? null
    return { place, key: `${place.sysId}:${place.slot}`, map, globe: rig?.globe ?? null, over: actor === undefined || rig === null ? null : { globe: rig.globe, slot: rig.slot, time: actor.time } }
  }

  private spotsOf(here: Here): TownSpot[] {
    const out: TownSpot[] = []
    const { map, globe } = here
    if (globe === null) {
      return out
    }
    for (const t of map.towns) {
      const p = globe.cellOnScreen(t.cell, map.land.cols, map.land.rows, this.at)
      if (p !== null) {
        out.push({ region: t.region, x: p.x, y: p.y, front: p.front, ruin: t.ruin, lit: p.lit })
      }
    }
    return out
  }

  /* Each tick after the scene is drawn: the towns' marks for the next pick, the glide, the held turn and the picture. */
  draw(wall: number): void {
    const dt = Number.isNaN(this.lastWall) ? 0 : Math.min(100, Math.max(0, wall - this.lastWall))
    this.lastWall = wall
    const here = this.here()
    this.spots = here === null ? [] : this.spotsOf(here)
    if (!this.active) {
      const turn = here === null || here.globe === null ? 0 : this.face.step(this.d.views.faceGoal ?? null, here.map, here.globe, wall, dt)
      if (turn !== 0) {
        this.close?.holdTurn(turn)
      }
      return
    }
    if (here === null || here.key !== this.placeKey) {
      this.end()
      return
    }
    if (this.goal !== null) {
      this.depthNow = glideDepth(this.depthNow, this.goal, dt, SURFACE_GLIDE_MS)
      if (this.depthNow === this.goal) {
        if (this.goal === 0) {
          this.end()
          return
        }
        this.goal = null
      }
    }
    this.near.step(dt)
    this.paint(here, wall, dt)
  }

  private paint(here: Here, wall: number, dt: number): void {
    const { map, globe } = here
    const cell = siteOf(map.land, this.region)
    const p = globe === null || cell < 0 ? null : globe.cellOnScreen(cell, map.land.cols, map.land.rows, this.at)
    if (p !== null) {
      this.anchor = { x: p.x * ART_SCALE, y: p.y * ART_SCALE }
    }
    if (globe !== null) {
      if (Number.isNaN(this.entryTurns)) {
        this.entryTurns = globe.shownTurns
      } else {
        this.close?.holdTurn(-turnDrift(globe.shownTurns, this.entryTurns) * TAU)
      }
    }
    const gone = this.d.running() ? dt / 1000 : 0
    this.anim += gone
    if (here.over !== null && cell >= 0) {
      this.sky.follow(here.over, cell, map.land.cols, map.land.rows, dt / 1000)
    }
    this.now = this.recordOf(here, this.region, wall)
    if (this.now === null) {
      this.view?.hide()
      return
    }
    const rec = this.now.record
    const vp = this.d.viewport()
    const scene = this.scenes.of(rec)
    const middle = scene.plan(wall / 1000) ?? this.middle
    const wanted = frameFor(vp, middle.cx, middle.cy)
    const t0 = performance.now()
    this.sky.light.ink = this.now.card.hex === undefined ? NO_INK : inkOf(this.now.card.hex)
    const shown = scene.follow(rec, this.way, wanted.frame, this.sky.light, wall / 1000)
    if (scene.frame !== null) {
      this.held = scene
      this.middle = middle
    }
    const frame = this.held?.frame ?? null
    if (this.held === null || frame === null) {
      this.view?.hide()
      return
    }
    const { cx, cy } = this.middle
    const placed = placedOn(this.held === scene ? wanted : frameFor(vp, cx, cy), frame)
    const pose = cityPose(this.depthNow, this.anchor, placed, ART_SCALE, cx, cy)
    this.near.apply(pose, vp)
    this.view ??= new CityOverlay(this.d.mount(), placed.frame)
    const image = this.view.imageFor(placed.frame)
    const still = reducedMotion()
    const blown = still ? 0 : this.anim
    if (!this.held.paint(blown, cloudsAt(blown, rec.seed), this.scenes.clouds, rec.family === FAMILY.deepglow ? Math.max(DEEP_ROOMS, this.sky.rooms) : this.sky.rooms, image.pixels)) {
      return
    }
    this.shownIn = Math.min(1, this.shownIn + dt / IMAGE_IN_MS)
    pose.image *= this.shownIn
    pose.backdrop *= this.shownIn
    const war = rec.cause === 0 ? cityWarOf(map, this.region, this.d.views.war?.marks ?? []) : null
    this.held.live(gone, this.anim, shown, this.sky.light, war, still, image.pixels)
    this.noteCost(performance.now() - t0)
    this.view.show(pose)
  }

  private noteCost(ms: number): void {
    this.costs.push(ms)
    if (this.costs.length > COST_SAMPLES) {
      this.costs.shift()
    }
  }

  /* The baker is started while the watched world's globe is in the close-up; near its last stop the town nearest the middle of the view is ordered, so the first notch into it finds its picture. */
  warm(): void {
    if (this.active) {
      return
    }
    const here = this.here()
    const row = here === null ? null : this.d.views.watch.rowOf(here.place.sysId, here.place.slot)
    if (here === null || row === null) {
      return
    }
    const look = this.look.lookOf(landKeyOfRow(this.d.seed, row), here.map.land)
    this.scenes.start()
    const wall = performance.now()
    if (look !== null && here.over !== null && this.d.camera.zoom >= this.d.camera.maxZoom * AHEAD_FROM && wall - this.aheadAt > AHEAD_EVERY_MS) {
      this.aheadAt = wall
      this.ahead(here, here.over, wall)
    }
  }

  private ahead(here: Here, over: SkyOver, wall: number): void {
    const vp = this.d.viewport()
    const town = middleTown(this.spots, vp.w / ART_SCALE / 2, vp.h / ART_SCALE / 2)
    const cell = town === null ? -1 : siteOf(here.map.land, town.region)
    const now = town === null || cell < 0 ? null : this.recordOf(here, town.region, wall)
    if (now === null) {
      return
    }
    this.sky.reset()
    this.sky.follow(over, cell, here.map.land.cols, here.map.land.rows, 0)
    this.sky.light.ink = now.card.hex === undefined ? NO_INK : inkOf(now.card.hex)
    const scene = this.scenes.of(now.record)
    const guide = scene.plan(wall / 1000)
    if (guide !== null) {
      scene.follow(now.record, null, frameFor(vp, guide.cx, guide.cy).frame, this.sky.light, wall / 1000)
    }
  }

  /* The city that stands on a region now, or its ruin, as the closest view reads it. */
  private recordOf(here: Here, region: number, wall: number): CityNow | null {
    const { map, place } = here
    const row = this.d.views.watch.rowOf(place.sysId, place.slot)
    const detail = this.d.views.detailOf(place)
    if (row === null || detail === null) {
      return null
    }
    const look = this.look.lookOf(landKeyOfRow(this.d.seed, row), map.land)
    /* Land that is being made anew takes a few frames, and the city stays as it was until then. */
    if (look === null) {
      return this.now
    }
    return this.records.read(map, detail, this.d.views.watch.detailStamp, this.d.views.snapshotsOf(map.rec)?.snaps ?? null, look, region, yearOn(row, this.d.views.civYear), wall)
  }

  /* The card's city, once the view is at the surface level. */
  card(): CityCardView | null {
    return this.active && isSurface(this.depthNow) ? (this.now?.card ?? null) : null
  }

  /* The breadcrumb's last step, once the view is at the surface level. */
  crumb(): string | null {
    return this.card()?.name ?? null
  }

  /* Dev: the depth, the town marks, the followed site, the light, the last bake and the draw cost on the page (ms). */
  readout(): { depth: number; near: number; region: number; light: { side: number; up: number; season: number; turns: number; rooms: number }; bakeMs: number; spots: TownSpot[]; city: string | null; record: Partial<CloserCity> | null; cost: { n: number; median: number; p90: number; max: number } } {
    const v = [...this.costs].sort((a, b) => a - b)
    const q = (k: number): number => (v.length === 0 ? 0 : v[Math.min(v.length - 1, Math.floor(k * v.length))])
    const rec = this.now?.record ?? null
    const { side, up, season, turns } = this.sky.light
    return { depth: this.depthNow, near: this.near.near, region: this.region, light: { side, up, season, turns, rooms: this.sky.rooms }, bakeMs: this.scenes.bakeMs, spots: this.spots, city: this.now?.name ?? null, record: rec === null ? null : withoutSite(rec), cost: { n: v.length, median: q(0.5), p90: q(0.9), max: v.at(-1) ?? 0 } }
  }
}
