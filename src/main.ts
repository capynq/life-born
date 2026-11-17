import './ui/style.css'
import { ART_SCALE, COSMIC } from './config'
import { Kind } from './sim/bodies'
import { Camera, FollowCentre, ViewGlide, ZOOM_STEP, systemViewAlpha, type ViewPose } from './render/camera'
import { C } from './render/palette'
import { pickTarget, type PickHit } from './render/pick'
import { Presenter } from './render/present'
import { SceneRenderer, clampedRadiusPx, type BodyMarker, type SceneState } from './render/scene'
import { planetAnchorInto, planetRadiusPx, type Point } from './render/planets'
import { followStats, type ProbeSample, type ProbeStats } from './render/followProbe'
import { FrameClock } from './render/frameClock'
import type { BodyView } from './render/view'
import { SimClient } from './worker/client'
import type { FrameData } from './worker/protocol'
import { Hud } from './ui/hud'
import { attachInput } from './ui/input'
import { parseParams } from './ui/params'
import { formatReport, formatRows, type BenchMessage, type MeasureRow } from './bench/measure'
import { runProfileLab } from './bench/profileLab'
import { runGravityLab } from './bench/gravityLab'
import { runStellarLab } from './bench/stellarLab'
import { runSystemsLab } from './bench/systemsLab'
import { runPlanetsLab } from './bench/planetsLab'
import { effectsFor } from './render/effects'
import { HabitabilityCache, NO_HABITABLE_WORLDS, OverlayPrefs, WorldCycle, summarizeStar, type WorldCandidate } from './render/planetOverlay'
import { actionForKey, type Action } from './ui/actions'
import { cardLines, describe as describeBody, galaxyCardLines, planetCardLines, systemSummary } from './ui/describe'
import { GalaxyTracker, type Galaxy } from './galaxies/tracker'
import { LiveMeasure, emptyLive, type LiveGalaxy } from './galaxies/measure'
import { layoutGalaxyLabels, type GalaxyLabel } from './galaxies/labels'
import { morphLabel } from './galaxies/morphology'
import { GalaxyLabels } from './ui/galaxyLabels'
import {
  displayOffsetInto,
  countPlanets,
  planetLostMessage,
  planetState,
  starLight,
  starSystemSeed,
  systemOfStar,
  type Offset,
  type PlanetSpec,
} from './systems'
import { ControlBar } from './ui/controls'
import { BodyTooltip } from './ui/tooltip'
import { InfoCard } from './ui/infoCard'
import { Toasts } from './ui/toasts'
import { Hints } from './ui/hints'
import { HelpOverlay } from './ui/help'
import { Onboarding } from './ui/onboarding'
import { GalaxyToasts, OverlayToasts, PlanetToasts, ToastPolicy } from './ui/toastPolicy'
import { SystemLabels } from './ui/systemLabels'
import { portraitLightInto, type Vec2 } from './ui/portrait'
import { takeCensus } from './ui/census'
import { Selection, indexOfId } from './ui/selection'
import { SpeedControl, SpeedLag, speedFromSearch } from './ui/speed'
import { browserStorage } from './ui/storage'

const FIT_FRACTION = 0.45
const SINGULARITY_CLICK_RADIUS = 14
const SHOCKWAVE_DURATION = 2.2
const FLASH_DURATION = 1.2
const FLASH_RADIUS = 40
const STAR_FLASH_RADIUS = 12
const STAR_FLASH_DURATION = 0.9
const COLLISION_FLASH_RADIUS = 16
const COLLISION_FLASH_DURATION = 1
const COLLISION_SHOCK_RADIUS = 60
const COLLISION_SHOCK_DURATION = 1.6
const COLLISION_NEBULA_RADIUS = 80
const COLLISION_NEBULA_DURATION = 60
const FPS_SMOOTHING = 0.1
const SYSTEM_PICK_ALPHA = 0.5
const RANDOM_SEED_RANGE = 4294967296
const PLANET_COUNT_INTERVAL_MS = 1000
const PROBE_SETTLE_MS = 500

const EMPTY_VIEW: BodyView = {
  count: 0,
  kind: new Uint8Array(0),
  x: new Float64Array(0),
  y: new Float64Array(0),
  radius: new Float64Array(0),
}

interface RenderFrame {
  view: BodyView
  time: number
  alpha: number
}

function requireElement(id: string): HTMLElement {
  const element = document.getElementById(id)
  if (!element) {
    throw new Error(`Life-Born: element with id "${id}" was not found`)
  }
  return element
}

function requireCanvas(id: string): HTMLCanvasElement {
  const element = document.getElementById(id)
  if (!(element instanceof HTMLCanvasElement)) {
    throw new Error(`Life-Born: canvas element with id "${id}" was not found`)
  }
  return element
}

function runBench(): void {
  requireCanvas('view').style.display = 'none'
  const output = requireElement('bench')
  output.hidden = false
  output.textContent = 'starting benchmark...'
  const rows: MeasureRow[] = []
  const worker = new Worker(new URL('./bench/bench.worker.ts', import.meta.url), { type: 'module' })
  worker.onmessage = (event: MessageEvent<BenchMessage>) => {
    const message = event.data
    if (message.type === 'progress') {
      rows.push(message.row)
      output.textContent = `measuring ${message.done}/${message.total}\n\n${formatRows(rows)}`
      return
    }
    worker.terminate()
    output.textContent = formatReport(message.rows)
    document.title = 'bench-done'
  }
  worker.onerror = (event: ErrorEvent) => {
    output.textContent = `benchmark failed: ${event.message}`
  }
}

function start(): void {
  const params = parseParams(location.search, () => (Math.random() * RANDOM_SEED_RANGE) >>> 0)
  if (params.lab === 'bench') {
    runBench()
    return
  }
  if (params.lab === 'profile') {
    runProfileLab()
    return
  }
  if (params.lab === 'gravity') {
    runGravityLab()
    return
  }
  if (params.lab === 'stellar') {
    runStellarLab()
    return
  }
  if (params.lab === 'systems') {
    runSystemsLab()
    return
  }
  if (params.lab === 'planets') {
    runPlanetsLab()
    return
  }
  const client = SimClient.create(params.seed)
  const clock = new FrameClock()
  client.onFrame = (frame) => {
    clock.push(frame)
  }

  const speed = new SpeedControl(speedFromSearch(location.search))
  const lag = new SpeedLag()
  let showDarkMatter = false
  const syncSpeed = (): void => {
    client.setSpeed(speed.speed)
  }
  syncSpeed()
  if (params.autobang) {
    client.command({ type: 'bang' })
  }

  const canvas = requireCanvas('view')
  const presenter = new Presenter(canvas)
  const scene = new SceneRenderer(1, 1, params.seed)
  const camera = new Camera()
  const ui = requireElement('ui')
  const hud = new Hud(ui)
  const controls = new ControlBar(ui, (action) => {
    dispatch(action)
  })
  const hints = new Hints(ui, () => {
    onboarding.skip()
  })
  const card = new InfoCard(ui, {
    onFollow: () => {
      dispatch('follow')
    },
    onClose: () => {
      clearSelection()
    },
    onSelectPlanet: (index) => {
      if (selection.id !== null) {
        selectPlanet(selection.id, index, systemOfStar(params.seed, selection.id).planets[index].name)
      }
    },
    onBack: () => {
      if (selection.id !== null) {
        selectStar(selection.id)
      }
    },
  })
  const tooltip = new BodyTooltip(ui)
  const toasts = new Toasts(ui)
  const help = new HelpOverlay(ui, {
    onShowTips: () => {
      onboarding.reset()
    },
  })

  const storage = browserStorage()
  const onboarding = new Onboarding(storage)
  const selection = new Selection()
  const toastPolicy = new ToastPolicy()
  const planetToasts = new PlanetToasts(storage)
  const overlayPrefs = new OverlayPrefs(storage)
  const overlayToasts = new OverlayToasts(storage)
  const habitability = new HabitabilityCache((id, mass) => summarizeStar(params.seed, id, mass))
  const worldCandidates: WorldCandidate[] = []
  const worldCycle = new WorldCycle()
  const systemLabels = new SystemLabels(ui)
  const galaxies = new GalaxyTracker(params.seed)
  const galaxyMeasure = new LiveMeasure(params.seed)
  const galaxyToasts = new GalaxyToasts(storage)
  const galaxyLabels = new GalaxyLabels(ui, (uid) => {
    selectGalaxyUid(uid)
  })
  const galaxyLive = emptyLive()
  const galaxyLabelList: GalaxyLabel[] = []
  let galaxySel: { uid: number; following: boolean } | null = null
  let galaxyNow: LiveGalaxy | null = null
  let planetSel: { index: number; name: string } | null = null
  const portraitOffset: Offset = { dx: 0, dy: 0 }
  const portraitLight: Vec2 = { x: 0, y: 0 }
  let planetCount = 0
  let nextPlanetCountMs = 0
  let probe: { wanted: number; mode: 'star' | 'planet'; from: number; samples: ProbeSample[]; resolve: (s: ProbeStats) => void } | null = null

  let artW = 1
  let artH = 1
  let fitted = false
  let pointer: { x: number; y: number } | null = null
  const now = (): number => performance.now()
  const fitZoom = (): number => (Math.min(artW, artH) * FIT_FRACTION) / COSMIC.radius

  let returnPose: ViewPose | null = null
  let glideToStar = true
  const glide = new ViewGlide()

  const selectedStarIndex = (): number => {
    const frame = client.latest
    if (!frame || selection.id === null) {
      return -1
    }
    const index = indexOfId(frame.id, frame.count, selection.id)
    return index >= 0 && frame.kind[index] === Kind.Star ? index : -1
  }

  const clearSelection = (): void => {
    planetSel = null
    galaxySel = null
    selection.clear()
  }

  const stopFollowing = (): void => {
    selection.stopFollowing()
    if (galaxySel !== null) {
      galaxySel.following = false
    }
  }

  const selectedGalaxy = (): Galaxy | undefined => (galaxySel === null ? undefined : galaxies.find(galaxySel.uid))

  const galaxyFitZoom = (radius: number): number =>
    Math.min(camera.maxZoom, Math.max(camera.minZoom, (Math.min(artW, artH) * FIT_FRACTION) / Math.max(radius, 1)))

  const selectGalaxyUid = (uid: number): void => {
    planetSel = null
    selection.clear()
    galaxySel = { uid, following: false }
  }

  const selectStar = (id: number): void => {
    planetSel = null
    galaxySel = null
    selection.select(id)
  }

  const selectPlanet = (starId: number, planetIndex: number, name: string): void => {
    galaxySel = null
    selection.select(starId)
    planetSel = { index: planetIndex, name }
  }

  const selectHit = (frame: FrameData, hit: PickHit): void => {
    if (hit.kind === 'planet') {
      const p = systemOfStar(params.seed, hit.starId).planets[hit.planetIndex]
      selectPlanet(hit.starId, hit.planetIndex, p.name)
      return
    }
    selectStar(frame.id[hit.index])
  }

  const followCentre = new FollowCentre()
  const followOffset: Offset = { dx: 0, dy: 0 }

  const plainView = (frame: FrameData): BodyView => ({
    count: frame.count,
    kind: frame.kind,
    x: frame.x,
    y: frame.y,
    radius: frame.radius,
    mass: frame.mass,
    id: frame.id,
    flags: frame.flags,
    life: frame.life,
  })

  const renderFrame = (frame: FrameData, at: number): RenderFrame => {
    const sample = clock.sample(at)
    if (sample === null || sample.count !== frame.count) {
      return { view: plainView(frame), time: frame.time, alpha: 1 }
    }
    return {
      view: {
        count: frame.count,
        kind: frame.kind,
        x: sample.x,
        y: sample.y,
        radius: frame.radius,
        mass: frame.mass,
        id: frame.id,
        flags: frame.flags,
        life: frame.life,
      },
      time: sample.time,
      alpha: sample.alpha,
    }
  }

  const hitAt = (view: BodyView, frame: FrameData, ax: number, ay: number, at: number, time: number): PickHit | null =>
    pickTarget(
      { count: frame.count, id: frame.id, kind: frame.kind, x: view.x, y: view.y, radius: frame.radius, flags: frame.flags },
      camera,
      ax,
      ay,
      time,
      params.seed,
      at / 1000,
    )

  const pickAt = (frame: FrameData, ax: number, ay: number, at: number): PickHit | null => {
    const rendered = renderFrame(frame, at)
    return hitAt(rendered.view, frame, ax, ay, at, rendered.time)
  }

  const planetAnchor: Point = { x: 0, y: 0 }
  const planetMarker = (view: BodyView, starIndex: number, starId: number, planetIndex: number, t: number): { marker: BodyMarker; planet: PlanetSpec } => {
    const planet = systemOfStar(params.seed, starId).planets[planetIndex]
    const sx = camera.worldToScreenX(view.x[starIndex])
    const sy = camera.worldToScreenY(view.y[starIndex])
    planetAnchorInto(planetAnchor, sx, sy, camera.zoom, planet, t)
    const radiusPx = planetRadiusPx(planet.radiusEarth)
    return {
      marker: {
        x: camera.screenToWorldX(planetAnchor.x),
        y: camera.screenToWorldY(planetAnchor.y),
        r: radiusPx / camera.zoom,
        px: radiusPx,
      },
      planet,
    }
  }

  const bodyMarker = (view: BodyView, index: number, realTime: number): BodyMarker => {
    const size = Math.max(1, view.radius[index] * camera.zoom)
    const flags = view.flags ? view.flags[index] : 0
    return {
      x: view.x[index],
      y: view.y[index],
      r: view.radius[index],
      px: clampedRadiusPx(view.kind[index], flags, size, realTime),
    }
  }

  const startGlide = (toStar: boolean): void => {
    glideToStar = toStar
    glide.start(camera.pose(), now())
  }

  const dive = (): void => {
    const diveable = galaxySel !== null ? selectedGalaxy() !== undefined : selectedStarIndex() >= 0
    if (!diveable) {
      return
    }
    if (returnPose === null) {
      returnPose = camera.pose()
    }
    startGlide(true)
  }

  const backOut = (): void => {
    stopFollowing()
    if (returnPose === null) {
      glide.cancel()
      camera.zoomAt(camera.viewW / 2, camera.viewH / 2, 1 / ZOOM_STEP)
      return
    }
    startGlide(false)
  }

  const settleGlide = (): void => {
    if (glideToStar) {
      if (galaxySel !== null) {
        galaxySel.following = true
        return
      }
      if (!selection.following) {
        selection.toggleFollow()
      }
      return
    }
    returnPose = null
  }

  const glideGoal = (index: number, view: BodyView): ViewPose => {
    if (!glideToStar) {
      return returnPose ?? camera.pose()
    }
    if (galaxySel !== null) {
      const galaxy = selectedGalaxy()
      if (galaxy !== undefined && galaxyNow !== null) {
        return { x: galaxyNow.x, y: galaxyNow.y, zoom: galaxyFitZoom(galaxy.radius) }
      }
      return { x: camera.x, y: camera.y, zoom: camera.zoom }
    }
    const zoom = camera.systemViewZoom()
    if (index >= 0) {
      return { x: view.x[index], y: view.y[index], zoom }
    }
    return { x: camera.x, y: camera.y, zoom }
  }

  const resetView = (): void => {
    glide.cancel()
    returnPose = null
    camera.x = 0
    camera.y = 0
    camera.zoom = fitZoom()
    stopFollowing()
  }

  const nextHabitableWorld = (): void => {
    const frame = client.latest
    const candidates: readonly WorldCandidate[] = frame && frame.epoch === 'cosmos' ? habitability.candidates(frame, worldCandidates) : []
    const pick = worldCycle.next(candidates, camera.x, camera.y)
    if (pick === null) {
      toasts.push([NO_HABITABLE_WORLDS])
      return
    }
    selectPlanet(pick.id, pick.bestIndex, systemOfStar(params.seed, pick.id).planets[pick.bestIndex].name)
    dive()
  }

  const dispatch = (action: Action): void => {
    switch (action) {
      case 'pause':
        speed.togglePause()
        syncSpeed()
        onboarding.notify('speedChanged', now())
        break
      case 'slower':
        speed.slower()
        syncSpeed()
        onboarding.notify('speedChanged', now())
        break
      case 'faster':
        speed.faster()
        syncSpeed()
        onboarding.notify('speedChanged', now())
        break
      case 'toggleDarkMatter':
        showDarkMatter = !showDarkMatter
        onboarding.notify('darkMatterToggled', now())
        break
      case 'zoomIn':
        glide.cancel()
        camera.zoomAt(camera.viewW / 2, camera.viewH / 2, ZOOM_STEP)
        onboarding.notify('zoomed', now())
        break
      case 'zoomOut':
        glide.cancel()
        camera.zoomAt(camera.viewW / 2, camera.viewH / 2, 1 / ZOOM_STEP)
        onboarding.notify('zoomed', now())
        break
      case 'resetView':
        resetView()
        break
      case 'diveIn':
        dive()
        break
      case 'diveOut':
        backOut()
        break
      case 'help':
        help.toggle()
        break
      case 'planetOverlay':
        if (overlayPrefs.toggle()) {
          toasts.push(overlayToasts.onEnabled())
        }
        break
      case 'nextWorld':
        nextHabitableWorld()
        break
      case 'follow':
        if (galaxySel !== null) {
          galaxySel.following = !galaxySel.following
        } else {
          selection.toggleFollow()
        }
        break
      case 'deselect':
        if (help.isOpen) {
          help.close()
        } else {
          clearSelection()
        }
        break
    }
  }

  const resize = (): void => {
    const size = presenter.resize(window.innerWidth, window.innerHeight, window.devicePixelRatio)
    artW = size.artW
    artH = size.artH
    scene.resize(artW, artH)
    camera.setView(artW, artH)
    if (!fitted) {
      fitted = true
      resetView()
    }
  }
  resize()
  window.addEventListener('resize', resize)

  attachInput(canvas, {
    onPan: (dx, dy) => {
      glide.cancel()
      camera.panBy(dx, dy)
      stopFollowing()
      pointer = null
      onboarding.notify('panned', now())
    },
    onZoom: (ax, ay, factor) => {
      glide.cancel()
      camera.zoomAt(ax, ay, factor)
      onboarding.notify('zoomed', now())
    },
    onClick: (ax, ay) => {
      const frame = client.latest
      if (!frame || frame.epoch === 'singularity') {
        const sx = camera.worldToScreenX(0)
        const sy = camera.worldToScreenY(0)
        if (Math.hypot(ax - sx, ay - sy) <= SINGULARITY_CLICK_RADIUS) {
          client.command({ type: 'bang' })
          return
        }
      }
      if (!frame) {
        clearSelection()
        return
      }
      const hit = pickAt(frame, ax, ay, now())
      if (hit === null) {
        clearSelection()
        return
      }
      selectHit(frame, hit)
      onboarding.notify('selected', now())
    },
    onDoubleClick: (ax, ay) => {
      const frame = client.latest
      const hit = frame ? pickAt(frame, ax, ay, now()) : null
      if (!frame || hit === null) {
        backOut()
        return
      }
      if (hit.kind === 'planet' || frame.kind[hit.index] === Kind.Star) {
        selectHit(frame, hit)
        dive()
      }
    },
    onHover: (ax, ay) => {
      pointer = { x: ax, y: ay }
    },
    onHoverEnd: () => {
      pointer = null
    },
    onKey: (key) => {
      const action = actionForKey(key)
      if (action !== null) {
        dispatch(action)
      }
    },
  })

  let lastFrameMs = performance.now()
  let fps = 60

  const tick = (): void => {
    const at = now()
    const realTime = at / 1000
    const elapsedMs = at - lastFrameMs
    lastFrameMs = at
    if (elapsedMs > 0) {
      fps += (1000 / elapsedMs - fps) * FPS_SMOOTHING
    }

    for (const event of client.drainEvents()) {
      toasts.push(toastPolicy.onEvent(event, at))
      if (event.type === 'bang') {
        onboarding.notify('bang', at)
        scene.effects.add({
          kind: 'shockwave',
          x: 0,
          y: 0,
          born: realTime,
          duration: SHOCKWAVE_DURATION,
          maxRadius: COSMIC.radius * 1.1,
          color: C.ice,
        })
        scene.effects.add({
          kind: 'flash',
          x: 0,
          y: 0,
          born: realTime,
          duration: FLASH_DURATION,
          radius: FLASH_RADIUS,
          color: C.white,
        })
      } else if (event.type === 'starBorn') {
        onboarding.notify('firstStar', at)
        scene.effects.add({
          kind: 'flash',
          x: event.x,
          y: event.y,
          born: realTime,
          duration: STAR_FLASH_DURATION,
          radius: STAR_FLASH_RADIUS,
          color: C.starPale,
        })
      } else if (event.type === 'starCollision') {
        scene.effects.add({
          kind: 'flash',
          x: event.x,
          y: event.y,
          born: realTime,
          duration: COLLISION_FLASH_DURATION,
          radius: COLLISION_FLASH_RADIUS,
          color: C.white,
        })
        scene.effects.add({
          kind: 'shockwave',
          x: event.x,
          y: event.y,
          born: realTime,
          duration: COLLISION_SHOCK_DURATION,
          maxRadius: COLLISION_SHOCK_RADIUS,
          color: C.peach,
        })
        scene.effects.add({
          kind: 'nebula',
          x: event.x,
          y: event.y,
          born: realTime,
          duration: COLLISION_NEBULA_DURATION,
          radius: COLLISION_NEBULA_RADIUS,
          ramp: event.remnantKind === Kind.BlackHole ? 'warm' : 'magenta',
          seed: Math.round(event.time * 1000) >>> 0,
        })
      } else if (event.type === 'capGrew') {
        hud.flashDust()
      } else {
        for (const effect of effectsFor(event, realTime)) {
          scene.effects.add(effect)
        }
      }
    }

    const frame = client.latest
    const epoch: SceneState['epoch'] = frame ? frame.epoch : 'singularity'
    if (frame) {
      const galaxyEvents = galaxies.observe(frame, frame.time, at)
      if (galaxyEvents !== null) {
        toasts.push(galaxyToasts.observe(galaxyEvents, at))
      }
    }
    const trackedGalaxy = selectedGalaxy()
    if (galaxySel !== null && trackedGalaxy === undefined) {
      clearSelection()
    }
    galaxyNow = frame && trackedGalaxy !== undefined ? galaxyMeasure.measure(frame, trackedGalaxy.members, galaxyLive) : null
    let view: BodyView = EMPTY_VIEW
    let systemTime = 0
    let renderAlpha = 1
    if (frame) {
      const rendered = renderFrame(frame, at)
      view = rendered.view
      systemTime = rendered.time
      renderAlpha = rendered.alpha
    }
    if (!selection.following || glide.active) {
      followCentre.release()
    }

    let selected: BodyMarker | undefined
    let hover: BodyMarker | undefined
    let labelStarId: number | undefined
    const systemAlpha = systemViewAlpha(camera.zoom * ART_SCALE)
    const census = takeCensus(frame)
    const starCount = census.stars
    if (frame) {
      toasts.push(toastPolicy.onCensus(census))
      if (starCount > 0) {
        onboarding.notify('firstStar', at)
      }
      habitability.refresh(frame, at)
      if (frame && at >= nextPlanetCountMs) {
        planetCount = countPlanets(frame, params.seed)
        nextPlanetCountMs = at + PLANET_COUNT_INTERVAL_MS
      }
      let index = selection.id === null ? -1 : indexOfId(frame.id, frame.count, selection.id)
      if (planetSel !== null && (index < 0 || frame.kind[index] !== Kind.Star)) {
        toasts.push([planetLostMessage(planetSel.name)])
        clearSelection()
        index = -1
      }
      if (glide.active) {
        const pose = glide.step(at, glideGoal(index, view))
        if (pose) {
          camera.setPose(pose)
        }
        if (!glide.active) {
          settleGlide()
        }
      }
      const status = selection.observe(index >= 0, at)
      if (selection.id === null) {
        planetSel = null
      }
      if (index >= 0) {
        labelStarId = selection.id ?? undefined
        const starMarker = bodyMarker(view, index, realTime)
        selected = starMarker
        const host = systemOfStar(params.seed, frame.id[index])
        if (planetSel !== null && systemAlpha >= SYSTEM_PICK_ALPHA) {
          selected = planetMarker(view, index, frame.id[index], planetSel.index, systemTime).marker
        }
        if (selection.following && !glide.active) {
          let tx = view.x[index]
          let ty = view.y[index]
          let key = `s${selection.id}`
          if (planetSel !== null) {
            const planet = host.planets[planetSel.index]
            displayOffsetInto(followOffset, planet.x, planet.e, planet.omega, planet.m0, planet.period, systemTime)
            tx += followOffset.dx
            ty += followOffset.dy
            key = `p${selection.id}:${planetSel.index}`
          }
          followCentre.follow(key, tx, ty, camera, at)
        }
        if (planetSel !== null) {
          const planet = host.planets[planetSel.index]
          const hostName = host.designation
          const mass = frame.mass[index]
          const planetInfo = planetState(planet, mass)
          card.showPlanet(planetCardLines(planet, planetInfo, hostName, starLight(mass)), selection.following, hostName)
          card.portrait.show(planet, planetInfo.cls, starSystemSeed(params.seed, frame.id[index]), planetSel.index, planetInfo.tempK)
          displayOffsetInto(portraitOffset, planet.x, planet.e, planet.omega, planet.m0, planet.period, systemTime)
          card.portrait.frame(systemTime, portraitLightInto(portraitLight, portraitOffset), at)
        } else {
          const states = host.planets.map((p) => planetState(p, frame.mass[index]))
          card.show(
            cardLines(
              frame.kind[index],
              frame.id[index],
              frame.mass[index],
              frame.vx[index],
              frame.vy[index],
              frame.x[index],
              frame.y[index],
              frame.flags[index],
              frame.age[index],
              frame.life[index],
              host.designation,
            ),
            selection.following,
            false,
            systemSummary(host, states),
            { key: frame.id[index], starSeed: starSystemSeed(params.seed, frame.id[index]), planets: host.planets, states },
          )
        }
      } else if (trackedGalaxy !== undefined && galaxySel !== null && galaxyNow !== null) {
        card.showGalaxy(
          galaxyCardLines({ name: trackedGalaxy.name, tag: trackedGalaxy.tag }, morphLabel(trackedGalaxy.morph, trackedGalaxy.size), galaxyNow),
          galaxySel.following,
        )
        if (galaxySel.following && !glide.active) {
          followCentre.follow(`g${galaxySel.uid}`, galaxyNow.x, galaxyNow.y, camera, at)
        }
      } else if (selection.id !== null && status === 'absorbed') {
        card.show(null, false, true)
      } else {
        card.hide()
      }

      if (probe !== null && at >= probe.from && index >= 0 && selection.following && !glide.active && systemOfStar(params.seed, frame.id[index]).planets.length > 0) {
        const k = planetSel !== null ? planetSel.index : 0
        const pm = planetMarker(view, index, frame.id[index], k, systemTime).marker
        const starX = camera.worldToScreenX(view.x[index])
        const starY = camera.worldToScreenY(view.y[index])
        const planetX = camera.worldToScreenX(pm.x)
        const planetY = camera.worldToScreenY(pm.y)
        const sample: ProbeSample = {
          starX,
          starY,
          planetX,
          planetY,
          targetX: probe.mode === 'planet' ? planetX : starX,
          targetY: probe.mode === 'planet' ? planetY : starY,
          camX: camera.x,
          camY: camera.y,
          alpha: renderAlpha,
          simTime: systemTime,
          dtMs: elapsedMs,
        }
        probe.samples.push(sample)
        if (probe.samples.length >= probe.wanted) {
          probe.resolve(followStats(probe.samples))
          probe = null
        }
      }

      if (pointer) {
        const hit = hitAt(view, frame, pointer.x, pointer.y, at, systemTime)
        if (hit !== null && hit.kind === 'planet') {
          const hovered = planetMarker(view, hit.starIndex, hit.starId, hit.planetIndex, systemTime)
          hover = hovered.marker
          tooltip.show(hovered.planet.name, pointer.x * ART_SCALE, pointer.y * ART_SCALE)
        } else if (hit !== null) {
          hover = bodyMarker(view, hit.index, realTime)
          tooltip.show(
            describeBody(frame.kind[hit.index], frame.mass[hit.index], frame.flags[hit.index]),
            pointer.x * ART_SCALE,
            pointer.y * ART_SCALE,
          )
        } else {
          tooltip.hide()
        }
      } else {
        tooltip.hide()
      }
    } else {
      card.hide()
      tooltip.hide()
    }

    const state: SceneState = {
      epoch,
      time: frame ? frame.time : 0,
      realTime,
      showDarkMatter,
      systemTime,
      labelStarId,
      selected,
      hover,
      planetMarks: overlayPrefs.enabled ? habitability : undefined,
    }
    scene.borders.update(view, galaxies.list, galaxies.linkWorld, at, galaxySel?.uid ?? galaxyLabels.hovered)
    scene.draw(view, camera, state)
    systemLabels.update(scene.systemLabels)
    galaxyLabels.update(layoutGalaxyLabels(galaxies.list, camera, galaxyLabelList, scene.borders))
    toasts.push(planetToasts.observe(scene.systemVisibility))
    presenter.present(scene.fb, scene.bloom)
    hud.update({
      planetCount,
      habitableCount: habitability.habitableTotal,
      galaxyCount: galaxies.list.length,
      time: state.time,
      epoch,
      count: frame ? frame.count : 0,
      dustCount: frame ? frame.dustCount : 0,
      dustCap: frame ? frame.dustCap : 0,
      starCount,
      remnantCount: census.remnants,
      speed: speed.speed,
      effectiveSpeed: frame ? frame.effectiveSpeed : 0,
      fps,
      stepMs: client.stats.stepMs,
      darkMatter: showDarkMatter,
    })
    const lagReading = lag.update(frame && !speed.paused ? speed.speed : 0, frame ? frame.effectiveSpeed : 0, at)
    controls.update({
      speed: speed.effective,
      effective: frame ? frame.effectiveSpeed : 0,
      lagging: lagReading.lagging,
      paused: speed.paused,
      darkMatter: showDarkMatter,
      planetOverlay: overlayPrefs.enabled,
      canSlower: speed.canSlower,
      canFaster: speed.canFaster,
      canDive: selectedStarIndex() >= 0 || galaxySel !== null,
    })
    onboarding.notify('tick', at)
    hints.show(onboarding.hint)

    requestAnimationFrame(tick)
  }
  if (import.meta.env.DEV) {
    const debugWindow = window as Window & {
      __lifeborn?: {
        selectPlanet(): string | null
        selectGalaxy(): string | null
        followProbe(frames: number, mode: 'star' | 'planet'): Promise<ProbeStats>
      }
    }
    debugWindow.__lifeborn = {
      followProbe: (frames: number, mode: 'star' | 'planet'): Promise<ProbeStats> =>
        new Promise<ProbeStats>((resolve) => {
          if (mode === 'star') {
            planetSel = null
          }
          if (selection.id !== null && !selection.following) {
            selection.toggleFollow()
          }
          probe = { wanted: frames, mode, from: now() + PROBE_SETTLE_MS, samples: [], resolve }
        }),
      selectPlanet: (): string | null => {
        const frame = client.latest
        if (!frame || frame.epoch !== 'cosmos') {
          return null
        }
        const cx = camera.viewW / 2
        const cy = camera.viewH / 2
        const stars: { index: number; dist: number }[] = []
        for (let i = 0; i < frame.count; i++) {
          if (frame.kind[i] !== Kind.Star) {
            continue
          }
          const sx = camera.worldToScreenX(frame.x[i]) - cx
          const sy = camera.worldToScreenY(frame.y[i]) - cy
          stars.push({ index: i, dist: Math.hypot(sx, sy) })
        }
        stars.sort((a, b) => a.dist - b.dist)
        const candidates = stars.filter((c) => systemOfStar(params.seed, frame.id[c.index]).planets.length > 0)
        if (candidates.length === 0) {
          return null
        }
        const pick = (): { index: number; planet: number } | null => {
          for (const c of candidates.slice(0, 20)) {
            const host = systemOfStar(params.seed, frame.id[c.index])
            const k = host.planets.findIndex((p) => {
              const st = planetState(p, frame.mass[c.index])
              return (st.cls === 'ocean' || st.cls === 'temperate') && st.inHabitableZone
            })
            if (k >= 0) {
              return { index: c.index, planet: k }
            }
          }
          return null
        }
        const chosen = pick() ?? { index: candidates[0].index, planet: 0 }
        const starId = frame.id[chosen.index]
        const planet = systemOfStar(params.seed, starId).planets[chosen.planet]
        glide.cancel()
        returnPose = camera.pose()
        camera.x = frame.x[chosen.index]
        camera.y = frame.y[chosen.index]
        camera.zoom = camera.systemViewZoom()
        selectPlanet(starId, chosen.planet, planet.name)
        if (!selection.following) {
          selection.toggleFollow()
        }
        return planet.name
      },
      selectGalaxy: (): string | null => {
        let largest: Galaxy | undefined
        for (const g of galaxies.list) {
          if (largest === undefined || g.count > largest.count) {
            largest = g
          }
        }
        if (largest === undefined) {
          return null
        }
        glide.cancel()
        returnPose = camera.pose()
        camera.x = largest.cx
        camera.y = largest.cy
        camera.zoom = galaxyFitZoom(largest.radius)
        selectGalaxyUid(largest.uid)
        return largest.name
      },
    }
  }
  requestAnimationFrame(tick)
}

start()
