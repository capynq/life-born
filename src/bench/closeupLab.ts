import { ART_SCALE } from '../config'
import { Kind } from '../sim/bodies'
import { Camera } from '../render/camera'
import { bodyRadiusPx, closeCameraPose, closeFrameFor, closeMaxZoom, familyZoom, moonBasePx, moonOrbitWorld, Z0 } from '../render/closeup'
import { lookFor, moonAnchorInto, moonBoundPx, moonOrbitPx, planetRadiusPx, type Point, type SystemLabel } from '../render/planets'
import { Presenter } from '../render/present'
import { SceneRenderer, type SceneState } from '../render/scene'
import type { BodyView } from '../render/view'
import { drawnOffsetInto, generateSystem, planetState, type Offset, type SystemSpec } from '../systems'
import { ringSpecFor } from '../surface/rings'

const RINGED = { seed: 21, planet: 4 }
const TEMPERATE = { seed: 32, planet: 2 }
const DEFAULT_MASS = 12
const STAR_ID = 1
const STAR_ART_BASE = 2
const STAR_ART_PER_LOG10_MASS = 0.5
const STOPS = ['system', 'family', 'close'] as const
type Stop = (typeof STOPS)[number]
const SAMPLE_LIMIT = 600
const LABEL_FONT = "12px 'Pixelify Sans', ui-monospace, Menlo, monospace"
const LABEL_COLOR = '#c0cbdc'
const FNV_OFFSET = 0x811c9dc5
const FNV_PRIME = 0x01000193
const MOON_CLASS = 'barren'

interface LabParams {
  sys: number
  planet: number
  moon: number
  stop: Stop
  t: number
  mass: number
}

interface DiscReading {
  cx: number
  cy: number
  r: number
  count: number
  hash: number
}

function parseParams(search: string): LabParams {
  const q = new URLSearchParams(search)
  const stopParam = q.get('stop')
  const stop: Stop = STOPS.find((s) => s === stopParam) ?? 'close'
  const preset = q.get('preset') === 'temperate' ? TEMPERATE : RINGED
  return {
    sys: Number(q.get('sys') ?? preset.seed),
    planet: Number(q.get('planet') ?? preset.planet),
    moon: Number(q.get('moon') ?? -1),
    stop,
    t: Number(q.get('t') ?? 0),
    mass: Number(q.get('mass') ?? DEFAULT_MASS),
  }
}

function moonWorldOrbit(spec: SystemSpec, planetIndex: number, moonIndex: number): number {
  const p = spec.planets[planetIndex]
  const bound = moonBoundPx(spec, planetIndex, Z0)
  return moonOrbitWorld(moonOrbitPx(bodyRadiusPx(planetRadiusPx(p.radiusEarth), Z0), p.moons[moonIndex], bound))
}

function focusOffsetInto(out: Offset, spec: SystemSpec, planetIndex: number, moonIndex: number, t: number): Offset {
  const p = spec.planets[planetIndex]
  drawnOffsetInto(out, p.x, p.e, p.omega, p.m0, p.period, t)
  if (moonIndex >= 0) {
    const anchor: Point = { x: 0, y: 0 }
    moonAnchorInto(anchor, 0, 0, moonWorldOrbit(spec, planetIndex, moonIndex), p.moons[moonIndex], t)
    out.dx += anchor.x
    out.dy += anchor.y
  }
  return out
}

function readDisc(fb: { width: number; height: number; pixels: Uint8Array }, lit: number, shade: number): DiscReading {
  let minX = Number.POSITIVE_INFINITY
  let maxX = Number.NEGATIVE_INFINITY
  let minY = Number.POSITIVE_INFINITY
  let maxY = Number.NEGATIVE_INFINITY
  let count = 0
  for (let y = 0; y < fb.height; y++) {
    for (let x = 0; x < fb.width; x++) {
      const v = fb.pixels[y * fb.width + x]
      if (v === lit || v === shade) {
        count++
        minX = Math.min(minX, x)
        maxX = Math.max(maxX, x)
        minY = Math.min(minY, y)
        maxY = Math.max(maxY, y)
      }
    }
  }
  if (count === 0) {
    return { cx: NaN, cy: NaN, r: 0, count: 0, hash: 0 }
  }
  let hash = FNV_OFFSET
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      hash = Math.imul(hash ^ fb.pixels[y * fb.width + x], FNV_PRIME) >>> 0
    }
  }
  return { cx: (minX + maxX) / 2, cy: (minY + maxY) / 2, r: (maxX - minX) / 2, count, hash }
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b)
  return sorted.length === 0 ? NaN : sorted[Math.floor(sorted.length / 2)]
}

export function runCloseupLab(): void {
  const canvas = document.getElementById('view')
  if (!(canvas instanceof HTMLCanvasElement)) {
    throw new Error('Life-Born: canvas element with id "view" was not found')
  }
  const params = parseParams(window.location.search)
  const spec = generateSystem(params.sys)
  const planetIndex = params.planet
  const planet = spec.planets[planetIndex]
  const moonIndex = params.moon >= 0 && params.moon < planet.moons.length ? params.moon : -1
  const planetClass = planetState(planet, params.mass).cls
  const focusLook = lookFor(moonIndex >= 0 ? MOON_CLASS : planetClass)
  const focusMoon = params.stop === 'close' ? moonIndex : -1
  const planetBase = planetRadiusPx(planet.radiusEarth)
  const ring = ringSpecFor(planet, planetClass)

  const presenter = new Presenter(canvas)
  const scene = new SceneRenderer(1, 1, params.sys)
  scene.resolveSystem = () => spec
  const camera = new Camera()
  const starArtPx = STAR_ART_BASE + STAR_ART_PER_LOG10_MASS * Math.log10(Math.max(params.mass, 1))
  const view: BodyView = {
    count: 1,
    kind: [Kind.Star],
    x: [0],
    y: [0],
    radius: [1],
    mass: [params.mass],
    id: [STAR_ID],
    flags: [0],
    life: [0],
    sysId: [STAR_ID],
    sysMask: [0],
    sysCut: [0],
  }

  const overlay = document.createElement('div')
  overlay.style.cssText = 'position:fixed;inset:0;pointer-events:none;overflow:hidden;'
  document.body.appendChild(overlay)
  const labelEls: HTMLDivElement[] = []

  const drawMs: number[] = []
  const focusOut: Offset = { dx: 0, dy: 0 }
  let zoom = 1
  const start = performance.now()

  const layout = (): void => {
    const size = presenter.resize(window.innerWidth, window.innerHeight)
    scene.resize(size.artW, size.artH)
    camera.setView(2 * Math.floor(size.artW / 2), 2 * Math.floor(size.artH / 2))
    view.radius = [starArtPx / camera.systemFrameZoom(spec)]
    zoom = zoomFor(params.stop, size.artW, size.artH)
  }

  const zoomFor = (stop: Stop, artW: number, artH: number): number => {
    if (stop === 'system') {
      return camera.systemFrameZoom(spec)
    }
    if (stop === 'family') {
      const outer = planet.moons.reduce((best, _m, j) => Math.max(best, moonWorldOrbit(spec, planetIndex, j)), 0)
      return familyZoom(planetBase, outer, artW, artH)
    }
    if (moonIndex >= 0) {
      const base = moonBasePx(planetBase, planet.moons[moonIndex].radiusEarth, planet.radiusEarth)
      return closeMaxZoom({ basePx: base, ringOuter: 0 }, artW, artH)
    }
    return closeMaxZoom({ basePx: planetBase, ringOuter: ring?.outer ?? 0 }, artW, artH)
  }

  const placeLabels = (labels: SystemLabel[]): void => {
    labels.forEach((label, k) => {
      if (labelEls.length <= k) {
        const el = document.createElement('div')
        el.style.cssText = `position:absolute;white-space:nowrap;font:${LABEL_FONT};color:${LABEL_COLOR};`
        overlay.appendChild(el)
        labelEls.push(el)
      }
      const el = labelEls[k]
      el.textContent = label.text
      el.style.display = ''
      el.style.left = `${label.x * ART_SCALE}px`
      el.style.top = `${label.y * ART_SCALE}px`
    })
    for (let k = labels.length; k < labelEls.length; k++) {
      labelEls[k].style.display = 'none'
    }
  }

  const frame = (now: number): void => {
    const t = params.t + (now - start) / 1000
    if (params.stop === 'system') {
      focusOut.dx = 0
      focusOut.dy = 0
    } else {
      focusOffsetInto(focusOut, spec, planetIndex, focusMoon, t)
    }
    const pose = closeCameraPose(closeFrameFor(0, 0, focusOut, zoom, camera.viewW, camera.viewH))
    camera.zoom = zoom
    camera.x = pose.x
    camera.y = pose.y
    const state: SceneState = {
      epoch: 'cosmos',
      time: t,
      realTime: t,
      showDarkMatter: false,
      systemTime: t,
      labelStarId: params.stop === 'system' ? STAR_ID : undefined,
    }
    const begin = performance.now()
    scene.draw(view, camera, state)
    drawMs.push(performance.now() - begin)
    if (drawMs.length > SAMPLE_LIMIT) {
      drawMs.shift()
    }
    presenter.present(scene.fb, scene.bloom)
    placeLabels(scene.systemLabels)
    requestAnimationFrame(frame)
  }

  const probe = window as unknown as Record<string, unknown>
  probe.__closeupLab = {
    params,
    zoom: () => zoom,
    viewport: () => ({ w: scene.fb.width, h: scene.fb.height, viewW: camera.viewW, viewH: camera.viewH }),
    drawCount: () => drawMs.length,
    medianDrawMs: () => median(drawMs),
    disc: () => readDisc(scene.fb, focusLook.lit, focusLook.shade),
    centre: () => ({ x: camera.viewW / 2, y: camera.viewH / 2 }),
  }

  layout()
  window.addEventListener('resize', layout)
  requestAnimationFrame(frame)
}
