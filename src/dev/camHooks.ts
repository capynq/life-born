import { ART_SCALE } from '../config'
import type { Camera } from '../render/camera'
import type { CloseBody } from '../render/closeup'
import type { CloseScene } from '../render/closeScene'
import { bodyPlaceInto } from '../render/strays'
import { nearImage } from '../render/period'
import { moonPathsPx } from '../render/moonLayout'
import { MOON_DOT_PX, moonAnchorInto, moonDrawPx, moonShown, planetAnchorInto, planetRadiusPx, type Point } from '../render/planets'
import { ballShare, shownPlanetPx } from '../render/worldWear/wornSize'
import { indexOfId, type SelectionView } from '../ui/selection'
import type { CameraControl } from '../app/cameraControl'
import type { Focus } from '../app/focus'
import type { CloseUp } from '../app/closeUp'
import type { FrameIntake } from '../app/frameIntake'
import type { SelectionControl } from '../app/selectionControl'
import type { WorldLookup } from '../app/worldLookup'
import { systemZoomAt } from '../app/pairFraming'

export interface CamHookPorts {
  camera: Camera
  cam: CameraControl
  closeUp: CloseUp
  intake: Pick<FrameIntake, 'drawn'>
  lookup: WorldLookup
  selection: SelectionView
  selector: SelectionControl
}

export interface DrawnBody {
  x: number
  y: number
  r: number | null
  src: 'close' | 'self' | 'map' | 'none'
  layer: number | null
}

export interface CamLogEntry {
  t: number
  zoom: number
  maxZoom: number
  x: number
  y: number
  sel: CloseBody | null
  subject: CloseBody | null
  flight: string | null
  glide: boolean
  scene: string | null
  bodies: DrawnBody[]
  follow: 'none' | 'star' | 'body'
  target: { x: number; y: number } | null
  jobStart: number | null
  spanMs: number
}

export interface CamHooks {
  camWatch(bodies: CloseBody[]): void
  camLogStart(limit?: number): void
  camLogTake(): CamLogEntry[]
  camDrawn(b: CloseBody): DrawnBody
  camBusy(): boolean
  camReset(starId: number): boolean
  camSystem(starId: number): { index: number; composition: string; radiusEarth: number; moons: number; present: boolean }[]
  camView(starId: number, zoom: number, dx: number, dy: number): boolean
  camFlyGalaxy(uid: number): boolean
  camTarget(): { x: number; y: number } | null
  camFlight(): { busy: boolean; arrive: string | null; elapsedMs: number | null; spanMs: number; planned: boolean; glide: boolean }
}

const NONE: DrawnBody = { x: NaN, y: NaN, r: null, src: 'none', layer: null }

/* Dev only: where each watched body was drawn on every frame (close-scene actor, the body's own close-up, or the map), read at the moment the frame's scene is noted as shown, with the camera pose that drew it. For the scripted camera probe. */
export function installCamHooks(p: CamHookPorts): void {
  const at: Point = { x: 0, y: 0 }
  const moonAt: Point = { x: 0, y: 0 }
  const orbits: number[] = []
  let watched: CloseBody[] = []
  let log: CamLogEntry[] | null = null
  let cap = 4000
  let shown: CloseScene | null = null

  /* The map's own geometry, as drawSystemFront and drawMoons place a planet and its moons around the star's screen point; a moon's orbit blends from the system layout to the world layout below Z0. */
  const mapOf = (b: CloseBody): DrawnBody => {
    const drawn = p.intake.drawn
    const i = drawn === null ? -1 : indexOfId(drawn.pick.id, drawn.pick.count, b.starId)
    if (drawn === null || i < 0) {
      return NONE
    }
    const period = p.camera.period
    const zoom = p.camera.zoom
    const sx = p.camera.worldToScreenX(nearImage(drawn.pick.x[i], p.camera.x, period))
    const sy = p.camera.worldToScreenY(nearImage(drawn.pick.y[i], p.camera.y, period))
    if (b.planetIndex === null && b.sun !== undefined && drawn.pick.pairs?.of(b.starId) !== undefined) {
      p.lookup.starWorld(b.starId, drawn.pick, drawn.systemTime, at, undefined, b.sun)
      return { x: p.camera.worldToScreenX(nearImage(at.x, p.camera.x, period)) * ART_SCALE, y: p.camera.worldToScreenY(nearImage(at.y, p.camera.y, period)) * ART_SCALE, r: null, src: 'map', layer: null }
    }
    if (b.planetIndex === null) {
      const { x, y } = bodyPlaceInto(at, drawn.pick, i)
      return { x: p.camera.worldToScreenX(nearImage(x, p.camera.x, period)) * ART_SCALE, y: p.camera.worldToScreenY(nearImage(y, p.camera.y, period)) * ART_SCALE, r: null, src: 'map', layer: null }
    }
    const spec = p.lookup.systemAround(b.starId)
    const planet = spec.planets[b.planetIndex]
    if (planet === undefined || p.lookup.slotOfStar(b.starId, b.planetIndex).state !== 'present') {
      return NONE
    }
    planetAnchorInto(at, sx, sy, zoom, planet, drawn.systemTime)
    const base = planetRadiusPx(planet.radiusEarth)
    const r = shownPlanetPx(spec, planet, zoom)
    const moon = b.moonIndex === null ? undefined : planet.moons[b.moonIndex]
    if (moon === undefined || b.moonIndex === null) {
      return { x: at.x * ART_SCALE, y: at.y * ART_SCALE, r: r * ART_SCALE, src: 'map', layer: null }
    }
    const orbit = moonPathsPx(spec, planet, zoom, orbits)[b.moonIndex]
    if (!moonShown(moon, orbit, r)) {
      return NONE
    }
    moonAnchorInto(moonAt, at.x, at.y, orbit, moon, drawn.systemTime)
    return { x: moonAt.x * ART_SCALE, y: moonAt.y * ART_SCALE, r: Math.max(MOON_DOT_PX, moonDrawPx(base, moon, planet.radiusEarth, zoom)) * ART_SCALE, src: 'map', layer: null }
  }

  const drawnOf = (b: CloseBody): DrawnBody => {
    const scene = shown
    if (scene !== null && scene.starId === b.starId) {
      const suns = scene.self?.suns
      if (b.planetIndex === null && suns !== undefined && b.sun !== undefined) {
        const [x, y] = b.sun === 0 ? [suns.at.ax, suns.at.ay] : [suns.at.bx, suns.at.by]
        return { x: x * ART_SCALE, y: y * ART_SCALE, r: suns.r[b.sun] * ART_SCALE, src: 'self', layer: null }
      }
      if (b.planetIndex === null && scene.self !== undefined && scene.planetIndex === null) {
        return { x: scene.self.cx * ART_SCALE, y: scene.self.cy * ART_SCALE, r: scene.self.r * ART_SCALE, src: 'self', layer: null }
      }
      const actor = scene.actors.find((a) => a.planetIndex === b.planetIndex && a.moonIndex === b.moonIndex)
      if (actor !== undefined) {
        return { x: actor.sx * ART_SCALE, y: actor.sy * ART_SCALE, r: actor.r * ballShare(actor.wear) * ART_SCALE, src: 'close', layer: actor.layer }
      }
    }
    return mapOf(b)
  }

  let lastTo: Focus | null = null
  let jobFrom: number | null = null
  const targetAt: Point = { x: 0, y: 0 }
  const resolveFocus = (f: Focus, out: Point): boolean => (p.cam as unknown as { drawnAt(f: Focus, out: Point): boolean }).drawnAt(f, out)
  const targetOnScreen = (): { x: number; y: number } | null => {
    if (lastTo === null || !resolveFocus(lastTo, targetAt)) {
      return null
    }
    return { x: p.camera.worldToScreenX(nearImage(targetAt.x, p.camera.x, p.camera.period)) * ART_SCALE, y: p.camera.worldToScreenY(nearImage(targetAt.y, p.camera.y, p.camera.period)) * ART_SCALE }
  }
  let glideFrom: number | null = null
  const closeSpan = (): number => (p.closeUp.glide as unknown as { spanMs: number }).spanMs
  const trackJob = (): void => {
    glideFrom = p.closeUp.glide.active ? (glideFrom ?? performance.now()) : null
    const job = p.cam.job
    if (job === null) {
      jobFrom = null
      return
    }
    if (jobFrom === null || lastTo !== job.to) {
      jobFrom = performance.now()
    }
    lastTo = job.to
  }

  const original = p.closeUp.noteShown.bind(p.closeUp)
  p.closeUp.noteShown = (scene: CloseScene | null): void => {
    original(scene)
    shown = scene
    trackJob()
    if (log === null || log.length >= cap) {
      return
    }
    const frame = p.intake.drawn
    log.push({
      t: performance.now(),
      zoom: p.camera.zoom,
      maxZoom: p.camera.maxZoom,
      x: p.camera.x,
      y: p.camera.y,
      sel: p.selector.bodyOfSelection() ?? (p.selection.id === null ? null : { starId: p.selection.id, planetIndex: null, moonIndex: null }),
      subject: p.closeUp.subject(),
      flight: p.cam.job === null ? null : p.cam.job.arrive,
      glide: p.closeUp.glide.active,
      scene: scene === null ? null : `${scene.starId}:${scene.planetIndex}:${scene.moonIndex}`,
      bodies: frame === null || indexOfId(frame.pick.id, frame.pick.count, watched[0]?.starId ?? -1) < 0 ? watched.map(() => NONE) : watched.map(drawnOf),
      follow: !p.selection.following ? 'none' : p.selection.followsBody ? 'body' : 'star',
      target: targetOnScreen(),
      jobStart: jobFrom ?? glideFrom,
      spanMs: p.cam.job === null && p.closeUp.glide.active ? closeSpan() : p.cam.glide.durationMs,
    })
  }

  const hooks: CamHooks = {
    camWatch: (bodies) => {
      watched = bodies.map((b) => ({ ...b }))
      lastTo = null
    },
    camLogStart: (limit = 4000) => {
      cap = limit
      log = []
    },
    camLogTake: () => {
      const out = log ?? []
      log = null
      return out
    },
    camDrawn: (b) => drawnOf(b),
    camReset: (starId) => {
      const drawn = p.intake.drawn
      const i = drawn === null ? -1 : indexOfId(drawn.pick.id, drawn.pick.count, starId)
      if (drawn === null || i < 0) {
        return false
      }
      p.cam.cancelMotion()
      p.closeUp.dropLock()
      p.selector.clear('probe')
      p.selector.selectStar(starId)
      p.selector.setFollowing(true)
      p.closeUp.syncMaxZoom()
      p.camera.place(nearImage(drawn.pick.x[i], p.camera.x, p.camera.period), nearImage(drawn.pick.y[i], p.camera.y, p.camera.period), systemZoomAt(p.camera, p.lookup, starId))
      return true
    },
    camView: (starId, zoom, dx, dy) => {
      const drawn = p.intake.drawn
      const i = drawn === null ? -1 : indexOfId(drawn.pick.id, drawn.pick.count, starId)
      if (drawn === null || i < 0) {
        return false
      }
      p.cam.cancelMotion()
      p.closeUp.dropLock()
      p.selector.clear('probe')
      p.closeUp.syncMaxZoom()
      lastTo = null
      p.camera.place(nearImage(drawn.pick.x[i], p.camera.x, p.camera.period) + dx, nearImage(drawn.pick.y[i], p.camera.y, p.camera.period) + dy, zoom)
      return true
    },
    camTarget: () => {
      const t = targetOnScreen()
      if (t !== null || watched[0] === undefined) {
        return t
      }
      const d = drawnOf(watched[0])
      return Number.isFinite(d.x) ? { x: d.x, y: d.y } : null
    },
    camFlyGalaxy: (uid) => {
      p.selector.selectGalaxy(uid)
      p.cam.flyToSelection()
      return p.cam.job !== null
    },
    camFlight: () => {
      const glide = p.closeUp.glide.active && p.cam.job === null
      const from = glide ? glideFrom : jobFrom
      return { busy: p.cam.job !== null || p.closeUp.glide.active, arrive: p.cam.job?.arrive ?? null, elapsedMs: from === null ? null : performance.now() - from, spanMs: glide ? closeSpan() : p.cam.glide.durationMs, planned: glide || p.cam.glide.planned, glide }
    },
    camBusy: () => p.cam.job !== null || p.closeUp.glide.active,
    camSystem: (starId) =>
      p.lookup.systemAround(starId).planets.map((planet, index) => ({ index, composition: planet.composition, radiusEarth: planet.radiusEarth, moons: planet.moons.length, present: p.lookup.slotOfStar(starId, index).state === 'present' })),
  }
  Object.assign((window as Window & { __lifeborn?: object }).__lifeborn ?? {}, hooks)
}
