import { ART_SCALE } from '../config'
import type { CloseBody } from '../render/closeup'
import type { CloseGlobe } from '../render/closeGlobe'
import type { CloseScene } from '../render/closeScene'
import { drawCloser, prepareCloser, reframeCloser, resolveCloser, type CloserScene } from '../render/closer/draw'
import { frameFor, type CloserView } from '../render/closer/frame'
import type { CloserCity } from '../render/closer/types'
import type { Projected } from '../render/worldMarks'
import { siteOf } from '../render/worldSite'
import type { WorldMap } from '../render/worldMap'
import type { CityCardView } from '../ui/cityRow'
import { CityOverlay } from '../render/cityOverlay'
import { drawCityWar } from '../render/cityWar'
import { LotWay } from '../render/way/lotWay'
import { cityWarOf } from './citySurfaceWar'
import { GlobeFace } from './citySurfaceFace'
import { CityLook } from './cityLook'
import { CityRecords, type CityNow } from './cityRecord'
import { FALLBACK_CYCLE_S, NIGHT_EASE_MS, SCENES_KEPT, SURFACE_GLIDE_MS } from './citySurface.constants'
import { cityPose, depthAfter, entersSurface, glideDepth, isSurface, nightOfCycle, nightOfLight, shownWindow, townUnder, turnDrift, type TownSpot } from './citySurfaceRules'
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
  views: Pick<WorldViews, 'mapOf' | 'detailOf' | 'snapshotsOf' | 'lookBack' | 'watch' | 'currentView' | 'faceGoal' | 'war'>
  placeOf(starId: number, slot: number): WorldPlace
  running(): boolean
  /* The element the picture is laid after (the game canvas), and the view in CSS pixels. */
  mount(): Element
  viewport(): CloserView
}

interface Here {
  place: WorldPlace
  key: string
  map: WorldMap
  globe: CloseGlobe | null
}

const TAU = Math.PI * 2

function withoutSite(rec: CloserCity): Partial<CloserCity> {
  const out: Partial<CloserCity> = { ...rec }
  delete out.site
  return out
}
const COST_SAMPLES = 240

/* The surface level (LB-133 step 5, design section 4): past the globe's closest stop, the wheel goes on into the town under the pointer of the watched home world, and the Closer renderer draws it from the world's own state as it stands, growing as the clock runs. The depth (0 the globe, 1 the city) is a second scalar past the camera's zoom: the camera rests at the globe's closest stop and is never moved here. It is reached only through CloseUp (the wheel, Esc, Backspace, a click) and is its one writer. While a city is shown the view is held still on the globe, so leaving puts the town back where it was entered. */
export class CitySurface {
  private close: CityClose | null = null
  private view: CityOverlay | null = null
  private readonly look: CityLook
  private readonly way = new LotWay()
  private readonly records = new CityRecords()
  private readonly face = new GlobeFace()
  private readonly scenes = new Map<number, CloserScene>()
  private readonly costs: number[] = []
  private readonly at: Projected = { x: 0, y: 0, front: false, lit: 0 }
  private spots: TownSpot[] = []
  private depthNow = 0
  private goal: number | null = null
  private region = -1
  private placeKey = ''
  private entryTurns = Number.NaN
  private anchor = { x: 0, y: 0 }
  private night = 0
  private anim = 0
  private lastWall = Number.NaN
  private now: CityNow | null = null

  constructor(private readonly d: CitySurfaceDeps) {
    this.look = new CityLook(d.seed)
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

  /* The wheel: past the globe's closest stop a wheel-in over a town goes into it; inside, the wheel moves the depth, and out to 0 gives the wheel back to the globe. */
  wheel(ax: number, ay: number, factor: number): boolean {
    if (!this.active) {
      const town = factor > 1 ? townUnder(this.spots, ax, ay) : null
      if (town === null || !entersSurface(factor, this.d.camera.zoom, this.d.camera.maxZoom, town.region)) {
        return false
      }
      this.begin(town)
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
    return true
  }

  private begin(town: TownSpot): void {
    this.face.cancel()
    this.region = town.region
    this.anchor = { x: town.x * ART_SCALE, y: town.y * ART_SCALE }
    this.entryTurns = Number.NaN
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
    this.region = -1
    this.now = null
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
    return { place, key: `${place.sysId}:${place.slot}`, map, globe: actor?.rig?.globe ?? null }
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
    this.paint(here, wall, dt)
  }

  private paint(here: Here, wall: number, dt: number): void {
    const { map, globe, place } = here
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
    if (this.d.running()) {
      this.anim += dt / 1000
    }
    const goal = p !== null ? nightOfLight(p.lit) : nightOfCycle(this.anim, FALLBACK_CYCLE_S)
    this.night += (goal - this.night) * Math.min(1, dt / NIGHT_EASE_MS)
    const row = this.d.views.watch.rowOf(place.sysId, place.slot)
    const detail = this.d.views.detailOf(place)
    const look = row === null ? null : this.look.lookOf(landKeyOfRow(this.d.seed, row), map.land)
    if (row === null || detail === null || look === null) {
      return
    }
    const snaps = this.d.views.snapshotsOf(map.rec)?.snaps ?? null
    this.now = this.records.read(map, detail, this.d.views.watch.detailStamp, snaps, look, this.region, row.year, wall)
    if (this.now === null) {
      this.view?.hide()
      return
    }
    const rec = this.now.record
    const vp = this.d.viewport()
    const scene = this.sceneFor(rec, vp)
    const { cx, cy } = scene.plan
    const placed = frameFor(vp, cx, cy)
    const pose = cityPose(this.depthNow, this.anchor, placed, ART_SCALE, cx, cy)
    this.view ??= new CityOverlay(this.d.mount(), placed.frame)
    const out = this.view.imageFor(placed.frame).data
    const t0 = performance.now()
    drawCloser(scene, rec, this.anim, this.way)
    resolveCloser(scene, rec, this.night, out)
    const war = rec.cause === 0 ? cityWarOf(map, this.region, this.d.views.war?.marks ?? []) : null
    if (war !== null) {
      drawCityWar(out, war, cx, cy, this.anim, placed.frame, shownWindow(pose, vp, placed.frame))
    }
    this.noteCost(performance.now() - t0)
    this.view.show(pose)
  }

  private sceneFor(city: CloserCity, vp: CloserView): CloserScene {
    const key = city.seed ^ (city.family << 28)
    let scene = this.scenes.get(key)
    if (scene === undefined) {
      scene = prepareCloser(city, (cx, cy) => frameFor(vp, cx, cy).frame)
      if (this.scenes.size >= SCENES_KEPT) {
        const first = this.scenes.keys().next().value
        if (first !== undefined) {
          this.scenes.delete(first)
        }
      }
    } else {
      reframeCloser(scene, city, frameFor(vp, scene.plan.cx, scene.plan.cy).frame)
      this.scenes.delete(key)
    }
    this.scenes.set(key, scene)
    return scene
  }

  private noteCost(ms: number): void {
    this.costs.push(ms)
    if (this.costs.length > COST_SAMPLES) {
      this.costs.shift()
    }
  }

  /* The ground of the watched world is made ahead (three steps, one a tick) while its globe is in the close-up, so the first notch into a town finds it ready. */
  warm(): void {
    if (this.active) {
      return
    }
    const here = this.here()
    const row = here === null ? null : this.d.views.watch.rowOf(here.place.sysId, here.place.slot)
    if (here !== null && row !== null) {
      this.look.lookOf(landKeyOfRow(this.d.seed, row), here.map.land)
    }
  }

  /* The card's city, once the view is at the surface level. */
  card(): CityCardView | null {
    return this.active && isSurface(this.depthNow) ? (this.now?.card ?? null) : null
  }

  /* The breadcrumb's last step, once the view is at the surface level. */
  crumb(): string | null {
    return this.card()?.name ?? null
  }

  /* Dev: the depth, the town marks, the followed site, the night, and the draw cost (draw plus resolve, ms). */
  readout(): { depth: number; region: number; night: number; spots: TownSpot[]; city: string | null; record: Partial<CloserCity> | null; cost: { n: number; median: number; p90: number; max: number } } {
    const v = [...this.costs].sort((a, b) => a - b)
    const q = (k: number): number => (v.length === 0 ? 0 : v[Math.min(v.length - 1, Math.floor(k * v.length))])
    const rec = this.now?.record ?? null
    return { depth: this.depthNow, region: this.region, night: this.night, spots: this.spots, city: this.now?.name ?? null, record: rec === null ? null : withoutSite(rec), cost: { n: v.length, median: q(0.5), p90: q(0.9), max: v.at(-1) ?? 0 } }
  }
}
