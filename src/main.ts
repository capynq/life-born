import './ui/style.css'
import { ART_SCALE, COSMIC } from './config'
import { Kind } from './sim/bodies'
import { Camera, ViewGlide, ZOOM_STEP, type ViewPose } from './render/camera'
import { C } from './render/palette'
import { pickBody } from './render/pick'
import { Presenter } from './render/present'
import { SceneRenderer, type BodyMarker, type SceneState } from './render/scene'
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
import { effectsFor } from './render/effects'
import { actionForKey, type Action } from './ui/actions'
import { cardLines, describe as describeBody } from './ui/describe'
import { ControlBar } from './ui/controls'
import { BodyTooltip } from './ui/tooltip'
import { InfoCard } from './ui/infoCard'
import { Toasts } from './ui/toasts'
import { Hints } from './ui/hints'
import { HelpOverlay } from './ui/help'
import { Onboarding } from './ui/onboarding'
import { ToastPolicy } from './ui/toastPolicy'
import { takeCensus } from './ui/census'
import { Selection, indexOfId } from './ui/selection'
import { SpeedControl, SpeedLag, speedFromSearch } from './ui/speed'
import { browserStorage } from './ui/storage'

const MAX_EXTRAPOLATION_S = 0.05
const MAX_FRAME_DT_S = 0.1
const FOLLOW_RATE = 6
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
const RANDOM_SEED_RANGE = 4294967296

const EMPTY_VIEW: BodyView = {
  count: 0,
  kind: new Uint8Array(0),
  x: new Float64Array(0),
  y: new Float64Array(0),
  radius: new Float64Array(0),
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
  const client = SimClient.create(params.seed)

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
      selection.clear()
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

  const startGlide = (toStar: boolean): void => {
    glideToStar = toStar
    glide.start(camera.pose(), now())
  }

  const dive = (): void => {
    if (selectedStarIndex() < 0) {
      return
    }
    if (returnPose === null) {
      returnPose = camera.pose()
    }
    startGlide(true)
  }

  const backOut = (): void => {
    selection.stopFollowing()
    if (returnPose === null) {
      glide.cancel()
      camera.zoomAt(camera.viewW / 2, camera.viewH / 2, 1 / ZOOM_STEP)
      return
    }
    startGlide(false)
  }

  const settleGlide = (): void => {
    if (glideToStar) {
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
    selection.stopFollowing()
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
      case 'follow':
        selection.toggleFollow()
        break
      case 'deselect':
        if (help.isOpen) {
          help.close()
        } else {
          selection.clear()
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
      selection.stopFollowing()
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
        selection.clear()
        return
      }
      const index = pickBody(
        { count: frame.count, id: frame.id, kind: frame.kind, x: frame.x, y: frame.y, radius: frame.radius },
        camera,
        ax,
        ay,
      )
      if (index < 0) {
        selection.clear()
        return
      }
      selection.select(frame.id[index])
      onboarding.notify('selected', now())
    },
    onDoubleClick: (ax, ay) => {
      const frame = client.latest
      const index = frame
        ? pickBody(
            { count: frame.count, id: frame.id, kind: frame.kind, x: frame.x, y: frame.y, radius: frame.radius },
            camera,
            ax,
            ay,
          )
        : -1
      if (!frame || index < 0) {
        backOut()
        return
      }
      if (frame.kind[index] === Kind.Star) {
        selection.select(frame.id[index])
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

  let scratchX = new Float64Array(0)
  let scratchY = new Float64Array(0)
  const extrapolatedView = (frame: FrameData, at: number): BodyView => {
    const n = frame.count
    if (scratchX.length < n) {
      scratchX = new Float64Array(Math.max(n, scratchX.length * 2))
      scratchY = new Float64Array(scratchX.length)
    }
    const ahead =
      Math.min(Math.max(0, at - client.latestReceivedAt) / 1000, MAX_EXTRAPOLATION_S) * frame.effectiveSpeed
    for (let i = 0; i < n; i++) {
      scratchX[i] = frame.x[i] + frame.vx[i] * ahead
      scratchY[i] = frame.y[i] + frame.vy[i] * ahead
    }
    return {
      count: n,
      kind: frame.kind,
      x: scratchX,
      y: scratchY,
      radius: frame.radius,
      mass: frame.mass,
      id: frame.id,
      flags: frame.flags,
      life: frame.life,
    }
  }

  const markerOf = (view: BodyView, index: number): BodyMarker => ({
    x: view.x[index],
    y: view.y[index],
    r: view.radius[index],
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
    let view: BodyView = EMPTY_VIEW
    if (frame) {
      view = epoch === 'cosmos' ? extrapolatedView(frame, at) : frame
    }

    let selected: BodyMarker | undefined
    let hover: BodyMarker | undefined
    const census = takeCensus(frame)
    const starCount = census.stars
    if (frame) {
      toasts.push(toastPolicy.onCensus(census))
      if (starCount > 0) {
        onboarding.notify('firstStar', at)
      }
      const index = selection.id === null ? -1 : indexOfId(frame.id, frame.count, selection.id)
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
      if (index >= 0) {
        selected = markerOf(view, index)
        if (selection.following && !glide.active) {
          const dt = Math.min(MAX_FRAME_DT_S, Math.max(0, elapsedMs) / 1000)
          const lead = frame.effectiveSpeed / FOLLOW_RATE
          camera.follow(
            view.x[index] + frame.vx[index] * lead,
            view.y[index] + frame.vy[index] * lead,
            FOLLOW_RATE,
            dt,
          )
          camera.snapToPixels()
        }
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
          ),
          selection.following,
          false,
        )
      } else if (selection.id !== null && status === 'absorbed') {
        card.show(null, false, true)
      } else {
        card.hide()
      }

      if (pointer) {
        const hoverIndex = pickBody(
          { count: frame.count, id: frame.id, kind: frame.kind, x: view.x, y: view.y, radius: view.radius },
          camera,
          pointer.x,
          pointer.y,
        )
        if (hoverIndex >= 0) {
          hover = markerOf(view, hoverIndex)
          tooltip.show(
            describeBody(frame.kind[hoverIndex], frame.mass[hoverIndex], frame.flags[hoverIndex]),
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

    const state: SceneState = { epoch, time: frame ? frame.time : 0, realTime, showDarkMatter, selected, hover }
    scene.draw(view, camera, state)
    presenter.present(scene.fb, scene.bloom)
    hud.update({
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
      canSlower: speed.canSlower,
      canFaster: speed.canFaster,
      canDive: selectedStarIndex() >= 0,
    })
    onboarding.notify('tick', at)
    hints.show(onboarding.hint)

    requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
}

start()
