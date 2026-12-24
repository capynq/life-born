import { describe, expect, test } from 'bun:test'
import { CloseUp } from '../src/app/closeUp'
import { CameraPhase } from '../src/app/phases/cameraPhase'
import { Camera } from '../src/render/camera'
import { CloseRigs, buildCloseScene, drawCloseScene, moonWorldOrbit } from '../src/render/closeScene'
import { HANDOFF_GLOBE_MIN_PX, moonDrawnOrbit, moonOffsetInto, planetOffsetInto } from '../src/render/closeFrame'
import { Z0, bodyRadiusPx, moonBasePx, type CloseBody } from '../src/render/closeup'
import type { CloseScene } from '../src/render/closeTypes'
import { Framebuffer } from '../src/render/framebuffer'
import { C } from '../src/render/palette'
import { drawnPlanetPx } from '../src/render/planetSize'
import { drawSystemFront } from '../src/render/planetSystem'
import { moonVisible, planetRadiusPx } from '../src/render/planets'
import { SceneRenderer } from '../src/render/scene'
import type { SceneState } from '../src/render/sceneState'
import { MOON_GLOBE_FROM_PX } from '../src/render/smallWorld.constants'
import { Kind } from '../src/sim/bodies'
import { starLight, systemOfStar, type SystemSpec } from '../src/systems'
import { ageHost, hostTimeOf } from '../src/systems/habitability'
import { Selection, lockFollowBody } from '../src/ui/selection'

const SEED = 1
const MASS = 12
const STAR = { x: 100, y: 50 }
const YEARS_PER_FRAME = 0.004
const FRAME_MS = 1000 / 60
const LAST_FRAME = 400

interface Shot {
  zoom: number
  gliding: boolean
  scene: CloseScene | null
  drawn: Uint8Array
  map: Uint8Array
}

/* The game's own close-up, camera phase and renderer over one star: `press` flies in or out as Enter and Esc do, and every frame is drawn as the game draws it and once more with the map alone from the same camera. */
class Flight {
  readonly spec: SystemSpec
  readonly camera = new Camera()
  readonly closeUp: CloseUp
  private readonly phase: CameraPhase
  private readonly renderer: SceneRenderer
  private readonly plain: SceneRenderer
  private readonly frame: Record<string, unknown>
  private readonly star: number
  private at = 0
  private years = 0

  constructor(star: number, body: CloseBody, viewW: number, viewH: number) {
    this.star = star
    this.spec = systemOfStar(SEED, star)
    this.camera.setView(viewW, viewH)
    this.camera.maxZoom = Z0
    this.camera.place(STAR.x, STAR.y, this.camera.systemFrameZoom(this.spec))
    const one = (v: number): Float64Array => Float64Array.of(v)
    this.frame = { count: 1, id: one(star), kind: one(Kind.Star), x: one(STAR.x), y: one(STAR.y), radius: one(0.4), mass: one(MASS), z: one(0.02), age: one(10), flags: one(0), sysId: one(star), time: 0, epochTime: 0 }
    const selection = new Selection()
    selection.select(star)
    selection.toggleFollow(false)
    const lookup = {
      hasLife: false,
      systemAround: () => this.spec,
      systemIdOfBody: () => star,
      hostAged: () => ageHost(MASS, null, hostTimeOf(this.frame as never, 0)),
      landed: () => undefined,
      worldStateOf: () => ({ cls: 'barren' }),
      focusWorld: (b: CloseBody, _view: unknown, t: number, out: { x: number; y: number }) => {
        const to = { dx: 0, dy: 0 }
        if (b.moonIndex !== null) {
          moonOffsetInto(to, this.spec, b.planetIndex!, b.moonIndex, t)
        } else if (b.planetIndex !== null) {
          planetOffsetInto(to, this.spec, b.planetIndex, t)
        }
        out.x = STAR.x + to.dx
        out.y = STAR.y + to.dy
        return true
      },
    }
    const selector = {
      planet: null,
      self: false,
      bodyOfSelection: () => body,
      stopFollowing: () => selection.stopFollowing(),
      chooseSelf: () => {},
      dropSelf: () => {},
      lockBody: () => lockFollowBody(selection),
      unlockBody: () => selection.setFollowBody(false),
      applyBody: () => {},
      selectPlanet: () => {},
    }
    this.closeUp = new CloseUp({
      seed: SEED,
      client: { latest: this.frame as never },
      camera: this.camera,
      intake: { drawn: { pick: this.frame, systemTime: 0 } } as never,
      selection,
      selector: selector as never,
      lookup: lookup as never,
      clouds: () => true,
      flight: { startFlight: () => {}, cancelFlight: () => {}, flyToSelection: () => {}, dive: () => {}, backOut: () => {}, remember: () => {}, busy: () => false, keepZoomPoint: () => {} },
      artW: () => viewW,
      artH: () => viewH,
      viewMinPx: () => Math.min(viewW, viewH),
      centres: () => [],
      blocked: () => {},
      now: () => this.at,
    })
    const cam = { glide: { active: false }, job: null, rideClose: () => {}, attachClose: () => {}, stepRide: () => {} }
    this.phase = new CameraPhase({ camera: this.camera, cam: cam as never, selection, closeUp: this.closeUp })
    this.renderer = new SceneRenderer(viewW, viewH, SEED)
    this.plain = new SceneRenderer(viewW, viewH, SEED)
    this.renderer.cloudLevel = this.plain.cloudLevel = 'off'
  }

  step(): Shot {
    this.at += FRAME_MS
    this.years += YEARS_PER_FRAME
    const { camera, closeUp } = this
    closeUp.syncMaxZoom()
    this.phase.step({ at: this.at, view: this.frame, systemTime: this.years, index: 0 } as never, this.frame as never)
    closeUp.beginFrame()
    const gliding = closeUp.glide.active
    const scene = closeUp.deep || gliding ? closeUp.buildFocus(this.frame as never, this.frame as never, this.years, this.at / 1000) : null
    const state = { epoch: 'cosmos', time: 0, realTime: this.at / 1000, systemTime: this.years, showDarkMatter: false, focusStarId: this.star, worldRig: closeUp.worlds.rig } as SceneState
    this.renderer.draw(this.frame as never, camera, { ...state, close: scene ?? undefined })
    this.plain.draw(this.frame as never, camera, state)
    return { zoom: camera.zoom, gliding, scene, drawn: this.renderer.fb.pixels, map: this.plain.fb.pixels }
  }
}

/* The pixels of a family (the planet, its moons and their paths) that are not the map's. */
function strayPixels(shot: Shot, spec: SystemSpec, viewW: number, viewH: number): number {
  const planet = shot.scene!.actors.find((a) => a.moonIndex === null && a.planetIndex === shot.scene!.planetIndex)!
  const p = spec.planets[planet.planetIndex]
  const reach = Math.ceil(Math.max(planet.r * 3, ...p.moons.map((_m, j) => moonDrawnOrbit(spec, planet.planetIndex, j, shot.zoom) * shot.zoom))) + 3
  let stray = 0
  for (let y = Math.max(0, Math.floor(planet.sy) - reach); y < Math.min(viewH, planet.sy + reach); y++) {
    for (let x = Math.max(0, Math.floor(planet.sx) - reach); x < Math.min(viewW, planet.sx + reach); x++) {
      stray += shot.drawn[y * viewW + x] === shot.map[y * viewW + x] ? 0 : 1
    }
  }
  return stray
}

function subjects(): { star: number; planetIndex: number }[] {
  const found: { star: number; planetIndex: number }[] = []
  for (let star = 1; star < 400 && found.length < 4; star++) {
    const spec = systemOfStar(SEED, star)
    const at = spec.planets.findIndex((p, k) => {
      const zoom = 200
      return p.moons.length > 1 && p.moons.some((_m, j) => moonVisible(moonDrawnOrbit(spec, k, j, zoom) * zoom, drawnPlanetPx(spec, p, zoom)))
    })
    if (at >= 0) {
      found.push({ star, planetIndex: at })
    }
  }
  return found
}

describe('Enter and Esc, frame by frame', () => {
  test('a planet and its moons are drawn as the map draws them until Z0, both ways, and its disc only grows going in and only shrinks coming out', () => {
    let compared = 0
    let withMoons = 0
    for (const { star, planetIndex } of subjects()) {
      for (const [viewW, viewH] of [[480, 300], [427, 267]] as const) {
        const flight = new Flight(star, { starId: star, planetIndex, moonIndex: null }, viewW, viewH)
        const { spec, closeUp } = flight
        for (let k = 0; k < 120; k++) {
          expect(flight.step().scene).toBeNull()
        }
        for (const way of [1, -1]) {
          if (way > 0) {
            closeUp.frame({ starId: star, planetIndex, moonIndex: null })
          } else {
            closeUp.leave()
          }
          let last = way > 0 ? 0 : Infinity
          let frames = 0
          for (let shot = flight.step(); shot.gliding; shot = flight.step()) {
            expect(frames++).toBeLessThan(LAST_FRAME)
            const focus = shot.scene!.actors.find((a) => a.planetIndex === planetIndex && a.moonIndex === null)!
            expect(focus.r).toBe(drawnPlanetPx(spec, spec.planets[planetIndex], shot.zoom))
            expect((focus.r - last) * way).toBeGreaterThanOrEqual(-1e-9)
            last = focus.r
            for (const a of shot.scene!.actors.filter((m) => m.moonIndex !== null)) {
              const orbit = moonDrawnOrbit(spec, a.planetIndex, a.moonIndex!, shot.zoom) * shot.zoom
              expect(a.alpha).toBe(moonVisible(orbit, drawnPlanetPx(spec, spec.planets[a.planetIndex], shot.zoom)) ? 1 : 0)
            }
            if (shot.zoom <= Z0) {
              expect(strayPixels(shot, spec, viewW, viewH)).toBe(0)
              compared++
              withMoons += shot.scene!.actors.some((a) => a.moonIndex !== null && a.alpha === 1) ? 1 : 0
            }
          }
          expect(frames).toBeGreaterThan(20)
        }
      }
    }
    expect(compared).toBeGreaterThan(200)
    expect(withMoons).toBeGreaterThan(100)
  }, 30_000)

  test('leaving a moon ends on the map\'s own picture of its planet and moons', () => {
    const { star, planetIndex } = subjects()[0]
    const flight = new Flight(star, { starId: star, planetIndex, moonIndex: 0 }, 480, 300)
    flight.closeUp.frame({ starId: star, planetIndex, moonIndex: 0 })
    let compared = 0
    for (const leave of [false, true]) {
      if (leave) {
        flight.closeUp.leave()
      }
      for (let shot = flight.step(); shot.gliding; shot = flight.step()) {
        if (shot.zoom <= Z0) {
          expect(strayPixels(shot, flight.spec, 480, 300)).toBe(0)
          compared++
        }
      }
    }
    expect(compared).toBeGreaterThan(10)
  })
})

describe('a neighbour that joins the close scene', () => {
  test('keeps its moons and their paths where the map had them', () => {
    const [W, H] = [480, 300]
    let seen = 0
    for (let star = 1; star < 3000 && seen < 12; star++) {
      const spec = systemOfStar(SEED, star)
      spec.planets.forEach((p, k) => {
        const zoom = (HANDOFF_GLOBE_MIN_PX * 1.001 * Z0) / planetRadiusPx(p.radiusEarth)
        const other = k === 0 ? 1 : k - 1
        if (p.moons.length === 0 || spec.planets[other] === undefined || drawnPlanetPx(spec, p, zoom) < HANDOFF_GLOBE_MIN_PX) {
          return
        }
        const centre = planetOffsetInto({ dx: 0, dy: 0 }, spec, other, 0)
        const own = planetOffsetInto({ dx: 0, dy: 0 }, spec, k, 0)
        const shiftX = Math.round((centre.dx - own.dx) * zoom)
        const shiftY = Math.round((centre.dy - own.dy) * zoom)
        const scene = buildCloseScene(new CloseRigs(), { starId: 1, spec, starSeed: 1, planetIndex: other, moonIndex: -1, mass: MASS, zoom, time: 0, viewW: W, viewH: H, shiftX, shiftY, slots: { mask: 0, cut: 0, forming: 0 } })!
        const at = scene.actors.find((a) => a.planetIndex === k && a.moonIndex === null)
        const moons = p.moons.map((m, j) => ({ r: bodyRadiusPx(moonBasePx(planetRadiusPx(p.radiusEarth), m.radiusEarth, p.radiusEarth), zoom), orbit: moonWorldOrbit(spec, k, j) * zoom }))
        const outer = Math.max(...moons.map((m) => m.orbit))
        if (at === undefined || moons.some((m) => m.r >= MOON_GLOBE_FROM_PX)) {
          return
        }
        const map = new Framebuffer(W, H)
        map.clear(C.void)
        drawSystemFront(map, W / 2 + shiftX - centre.dx * zoom, H / 2 + shiftY - centre.dy * zoom, zoom, { ...spec, planets: [p] }, starLight(MASS), 0, 1, { emissive: false, names: null, discs: null, visibility: null, gapSpec: spec })
        const close = new Framebuffer(W, H)
        close.clear(C.void)
        drawCloseScene(close, { ...scene, actors: scene.actors.filter((a) => a.planetIndex === k), rings: scene.rings.filter((r) => r.cx === at.sx) }, 1)
        let lit = 0
        for (let y = 0; y < H; y++) {
          for (let x = 0; x < W; x++) {
            const d = Math.hypot(x + 0.5 - at.sx, y + 0.5 - at.sy)
            if (d > at.r * 2.6 && d < outer + 3) {
              expect(close.get(x, y)).toBe(map.get(x, y))
              lit += map.get(x, y) === C.void ? 0 : 1
            }
          }
        }
        seen += lit > 0 ? 1 : 0
      })
    }
    expect(seen).toBeGreaterThan(5)
  })
})
