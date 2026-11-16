import './ui/style.css'
import { COSMIC } from './config'
import { Kind } from './sim/bodies'
import { Camera } from './render/camera'
import { C } from './render/palette'
import { Presenter } from './render/present'
import { SceneRenderer, type SceneState } from './render/scene'
import type { BodyView } from './render/view'
import { SimClient } from './worker/client'
import type { FrameData } from './worker/protocol'
import { Hud } from './ui/hud'
import { attachInput } from './ui/input'
import { parseParams } from './ui/params'
import { formatReport, formatRows, type BenchMessage, type MeasureRow } from './bench/measure'

const MIN_SPEED = 0.25
const MAX_SPEED = 8
const FIT_FRACTION = 0.45
const SINGULARITY_CLICK_RADIUS = 14
const MAX_EXTRAPOLATION_S = 0.05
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
  const client = SimClient.create(params.seed)

  let speed = params.speed
  let lastSpeed = params.speed > 0 ? params.speed : 1
  let showDarkMatter = false
  const setSpeed = (next: number): void => {
    speed = next
    if (next > 0) {
      lastSpeed = next
    }
    client.setSpeed(next)
  }
  setSpeed(speed)
  if (params.autobang) {
    client.command({ type: 'bang' })
  }

  const canvas = requireCanvas('view')
  const presenter = new Presenter(canvas)
  const scene = new SceneRenderer(1, 1, params.seed)
  const camera = new Camera()
  const hud = new Hud(requireElement('ui'))

  let artW = 1
  let artH = 1
  let fitted = false
  const fitZoom = (): number => (Math.min(artW, artH) * FIT_FRACTION) / COSMIC.radius

  const resize = (): void => {
    const size = presenter.resize(window.innerWidth, window.innerHeight, window.devicePixelRatio)
    artW = size.artW
    artH = size.artH
    scene.resize(artW, artH)
    camera.setView(artW, artH)
    if (!fitted) {
      fitted = true
      camera.x = 0
      camera.y = 0
      camera.zoom = fitZoom()
    }
  }
  resize()
  window.addEventListener('resize', resize)

  attachInput(canvas, {
    onPan: (dx, dy) => {
      camera.panBy(dx, dy)
    },
    onZoom: (ax, ay, factor) => {
      camera.zoomAt(ax, ay, factor)
    },
    onClick: (ax, ay) => {
      const frame = client.latest
      if (frame && frame.epoch !== 'singularity') {
        return
      }
      const sx = camera.worldToScreenX(0)
      const sy = camera.worldToScreenY(0)
      if (Math.hypot(ax - sx, ay - sy) <= SINGULARITY_CLICK_RADIUS) {
        client.command({ type: 'bang' })
      }
    },
    onKey: (key) => {
      switch (key) {
        case ' ':
          setSpeed(speed > 0 ? 0 : lastSpeed)
          break
        case ']':
          setSpeed(Math.min(MAX_SPEED, (speed > 0 ? speed : lastSpeed) * 2))
          break
        case '[':
          setSpeed(Math.max(MIN_SPEED, (speed > 0 ? speed : lastSpeed) / 2))
          break
        case '0':
          camera.x = 0
          camera.y = 0
          camera.zoom = fitZoom()
          break
        case 'd':
          showDarkMatter = !showDarkMatter
          break
      }
    },
  })

  let scratchX = new Float64Array(0)
  let scratchY = new Float64Array(0)
  const extrapolatedView = (frame: FrameData, now: number): BodyView => {
    const n = frame.count
    if (scratchX.length < n) {
      scratchX = new Float64Array(Math.max(n, scratchX.length * 2))
      scratchY = new Float64Array(scratchX.length)
    }
    const ahead =
      Math.min(Math.max(0, now - client.latestReceivedAt) / 1000, MAX_EXTRAPOLATION_S) * frame.effectiveSpeed
    for (let i = 0; i < n; i++) {
      scratchX[i] = frame.x[i] + frame.vx[i] * ahead
      scratchY[i] = frame.y[i] + frame.vy[i] * ahead
    }
    return { count: n, kind: frame.kind, x: scratchX, y: scratchY, radius: frame.radius, mass: frame.mass }
  }

  const countStars = (frame: FrameData | null): number => {
    if (!frame) {
      return 0
    }
    let stars = 0
    for (let i = 0; i < frame.count; i++) {
      if (frame.kind[i] === Kind.Star) {
        stars++
      }
    }
    return stars
  }

  let lastFrameMs = performance.now()
  let fps = 60

  const tick = (): void => {
    const now = performance.now()
    const realTime = now / 1000
    const elapsedMs = now - lastFrameMs
    lastFrameMs = now
    if (elapsedMs > 0) {
      fps += (1000 / elapsedMs - fps) * FPS_SMOOTHING
    }

    for (const event of client.drainEvents()) {
      if (event.type === 'bang') {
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
      }
    }

    const frame = client.latest
    const epoch: SceneState['epoch'] = frame ? frame.epoch : 'singularity'
    let view: BodyView = EMPTY_VIEW
    if (frame) {
      view = epoch === 'cosmos' ? extrapolatedView(frame, now) : frame
    }
    const state: SceneState = { epoch, time: frame ? frame.time : 0, realTime, showDarkMatter }

    scene.draw(view, camera, state)
    presenter.present(scene.fb, scene.bloom)
    hud.update({
      time: state.time,
      epoch,
      count: frame ? frame.count : 0,
      dustCount: frame ? frame.dustCount : 0,
      dustCap: frame ? frame.dustCap : 0,
      starCount: countStars(frame),
      speed,
      effectiveSpeed: frame ? frame.effectiveSpeed : 0,
      fps,
      stepMs: client.stats.stepMs,
      darkMatter: showDarkMatter,
    })
    hud.setHint(epoch === 'singularity' ? 'click the singularity' : null)

    requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
}

start()
