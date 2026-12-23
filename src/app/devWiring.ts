import { ART_SCALE } from '../config'
import { cameraReadoutOf, type CameraReadout } from '../ui/devReadouts'
import { installCamHooks } from '../dev/camHooks'
import { installCivHooks } from '../dev/civHooks'
import { installHandHooks } from '../dev/handHooks'
import { installWorldHooks } from '../dev/worldHooks'
import { installImpactHooks } from '../dev/impactHooks'
import { installRoomHooks } from '../dev/roomHooks'
import type { ViewRoom } from './viewRoom'
import { installTripHooks } from '../dev/tripHooks'
import type { ImpactWiring } from './impactWiring'
import type { HandWiring } from './handWiring'
import { installDevHooks } from '../dev/hooks'
import type { FinaleController } from './finaleController'
import type { Camera } from '../render/camera'
import type { SceneRenderer } from '../render/scene'
import type { SystemSpec } from '../systems/types'
import { indexOfId, type SelectionView } from '../ui/selection'
import { nearImage } from '../render/period'
import type { SpeedControl } from '../ui/speed'
import type { SimClient } from '../worker/client'
import type { CameraControl } from './cameraControl'
import type { CloseUp } from './closeUp'
import { focusKeyOf } from './focus'
import type { FrameIntake } from './frameIntake'
import type { GalaxyWatch } from './galaxies'
import type { Input } from './input'
import type { FrameLoop } from './loop'
import type { Markers } from './markers'
import type { PaceControl } from './paceControl'
import type { DevPorts } from './ports'
import type { SelectionControl } from './selectionControl'
import type { WorldLookup } from './worldLookup'
import type { CivLayer } from './civLayer'
import type { WorldViews } from './worldViews'
import { installCityHooks } from '../dev/cityHooks'
import { installDeathHooks } from '../dev/deathHooks'
import { installBangHooks } from '../dev/bangHooks'
import type { BangStage } from './bangStage'

export interface DevWiring {
  seed: number
  client: SimClient
  intake: FrameIntake
  camera: Camera
  scene: SceneRenderer
  selection: SelectionView
  selector: SelectionControl
  galaxyWatch: GalaxyWatch
  speed: SpeedControl
  cam: CameraControl
  closeUp: CloseUp
  input: Input
  markers: Markers
  lookup: WorldLookup
  loop: FrameLoop
  now: () => number
  finale: FinaleController
  bang: BangStage
  pace: PaceControl
  civs: CivLayer
  hand: HandWiring
  worldViews: WorldViews
  impacts: ImpactWiring
  room: ViewRoom
}

/* The `window.__lifeborn` hooks of the dev build: ports onto the controllers for tests and probes. */
export function wireDevHooks(w: DevWiring): void {
  const { seed, client, intake, camera, scene, selection, selector, galaxyWatch, speed, cam, closeUp, input, markers, lookup, loop, now, finale, pace } = w
  const galaxies = galaxyWatch.tracker
  scene.borders.statsEnabled = true
  const cameraReadout = (): CameraReadout =>
    cameraReadoutOf({
      x: camera.x,
      y: camera.y,
      zoom: camera.zoom,
      stop: closeUp.stop(),
      bodyFollow: selection.following,
      bodyId: selection.id ?? null,
      galaxyFollow: galaxyWatch.sel !== null && galaxyWatch.sel.following,
      galaxyUid: galaxyWatch.sel?.uid ?? null,
    })
  const ports: DevPorts = {
    frame: {
      latest: () => client.latest,
      simTime: () => client.latest?.time ?? 0,
    },
    clock: { now },
    camera: {
      readout: cameraReadout,
      motion: () => ({
        flight: cam.job === null ? null : cam.job.arrive,
        flightMs: cam.job === null || !cam.glide.planned ? null : cam.glide.durationMs,
        flightFrom: cam.job === null || cam.job.from === null ? null : focusKeyOf(cam.job.from),
        lock: closeUp.inLock(),
        targetScreen: cam.focusScreen === null ? null : [cam.focusScreen.x * ART_SCALE, cam.focusScreen.y * ART_SCALE],
      }),
      pose: () => ({ x: camera.x, y: camera.y, zoom: camera.zoom }),
      setPose: (x: number, y: number, zoom: number) => { camera.place(x, y, zoom) },
      maxZoom: () => camera.maxZoom,
      viewSize: () => ({ width: camera.viewW, height: camera.freeH }),
      worldToScreen: (x: number, y: number) => ({ x: camera.worldToScreenX(x), y: camera.worldToScreenY(y) }),
      systemZoom: (spec: SystemSpec) => camera.systemFrameZoom(spec),
      galaxyZoom: (radius: number) => cam.size.galaxyFitZoom(radius),
      cancelMotion: () => cam.cancelMotion(),
      rememberReturn: () => cam.back.remember(),
      dive: () => cam.dive(),
    },
    selection: {
      starId: () => selection.id,
      sun: () => selector.sun,
      following: () => selection.following,
      followsBody: () => selection.followsBody,
      followKey: () => (selection.following ? cam.followingKey : null),
      planet: () => selector.planet,
      selectStar: (id: number) => selector.selectStar(id),
      selectPlanet: (starId: number, planetIndex: number, name: string) => selector.selectPlanet(starId, planetIndex, name),
      selectMoon: (starId: number, planetIndex: number, moonIndex: number) => selector.selectMoon(starId, planetIndex, moonIndex),
      selectGalaxy: (uid: number) => selector.selectGalaxy(uid),
      dropPlanet: () => { selector.dropPlanet() },
      followLargestGalaxy: () => {
        const largest = [...galaxies.list].sort((a, b) => b.count - a.count)[0]
        if (largest !== undefined) {
          selector.selectGalaxy(largest.uid)
          selector.setFollowing(true)
        }
      },
      setFollowing: (on) => selector.setFollowing(on),
    },
    speed: {
      speed: () => speed.speed,
      step: (direction: 'faster' | 'slower') => input.dispatch(direction),
    },
    probe: { arm: (wanted, mode, from, resolve) => { cam.sampler.arm(wanted, mode, from, resolve) } },
  }
  installDevHooks(ports, {
    seed,
    pace: { pace, speed, syncSpeed: () => pace.sync(), latest: () => client.latest, visual: () => loop.visual() },
    finale: () => finale.readout(),
    gravity: () => ({ threads: client.stats.gravityThreads ?? 0, pooled: client.stats.gravityPooled ?? 0 }),
    borderStats: () => scene.borders.lastStats(),
    borderAnchor: (uid) => scene.borders.anchorOf(uid),
    galaxyList: () => galaxies.list,
    galaxy: (uid) => galaxies.find(uid),
    selectedGalaxyUid: () => (galaxyWatch.sel === null ? null : galaxyWatch.sel.uid),
    labelledGalaxyUids: () => new Set(galaxyWatch.labelList.filter((label) => !label.forming).map((label) => label.uid)),
    holeFacts: (galaxy) => galaxyWatch.holeFacts(galaxy, { stellarMass: galaxy.stellarMass }),
    drawTimes: () => loop.drawTimes(),
    drawn: () => intake.drawn,
    planetAnchor: markers.anchor,
    systemAround: lookup.systemAround,
    hostAt: lookup.hostAt,
    worldState: lookup.worldStateOf,
    clearLog: () => selector.clearLog,
    shownClose: () => closeUp.shown,
    pickAt: (ax, ay) => {
      const hit = markers.pickDrawn(ax, ay, false)
      const pick = intake.drawn?.pick
      if (hit === null || pick === undefined) {
        return null
      }
      return hit.kind === 'body' ? { kind: `body:${pick.kind[hit.index]}`, starId: pick.id[hit.index], planet: null, moon: null } : { kind: hit.kind, starId: hit.starId, planet: hit.planetIndex, moon: hit.kind === 'moon' ? hit.moonIndex : null }
    },
  })
  installCamHooks({ camera, cam, closeUp, intake, lookup, selection, selector })
  installCivHooks({ latest: () => client.latest, command: (command) => client.command(command), layer: w.civs })
  installHandHooks(w.hand)
  installImpactHooks({
    seed,
    latest: () => client.latest,
    wiring: w.impacts,
    probe: {
      drawn: () => intake.drawn,
      toScreen: (x, y) => ({ x: camera.worldToScreenX(nearImage(x, camera.x, camera.period)), y: camera.worldToScreenY(nearImage(y, camera.y, camera.period)) }),
      zoom: () => camera.zoom,
      artScale: ART_SCALE,
      selectComet: (starId, slot, key) => selector.selectComet(starId, slot, key),
      shownComet: () => closeUp.shown?.comet ?? null,
    },
  })
  installTripHooks(w.impacts.trips)
  installDeathHooks(scene, now)
  installBangHooks(w.bang)
  installCityHooks(() => closeUp.city?.readout() ?? null)
  installRoomHooks(w.room)
  const worldSource = { worlds: client.worlds, watchWorld: (world: { sysId: number; slot: number } | null) => w.worldViews.watch.pin(world), worldLookBack: (rec: number) => client.worldLookBack(rec) }
  installWorldHooks(worldSource, (hostId, slot) => {
    const frame = client.latest
    const at = frame === null ? -1 : indexOfId(frame.id, frame.count, hostId)
    const planets = frame === null || at < 0 ? [] : lookup.hostAt(frame, at).planets
    const planetIndex = planets.findIndex((p) => p.index === slot)
    if (frame === null || planetIndex < 0) {
      return false
    }
    cam.cancelMotion()
    camera.place(nearImage(frame.x[at], camera.x, frame.period), nearImage(frame.y[at], camera.y, frame.period), camera.systemFrameZoom(lookup.hostAt(frame, at)))
    selector.selectPlanet(hostId, planetIndex, planets[planetIndex].name)
    selector.setFollowing(true)
    return true
  }, w.worldViews)
}
