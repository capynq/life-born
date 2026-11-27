import { ART_SCALE } from '../config'
import { Kind } from '../sim/bodies'
import { Camera } from '../render/camera'
import { buildCloseScene, CloseRigs, moonWorldOrbit, moonOffsetInto, planetOffsetInto, type CloseScene } from '../render/closeScene'
import { closeCameraPose, closeFrameFor, closeMaxZoom, familyZoom, moonBasePx, Z0 } from '../render/closeup'
import { planetRadiusPx, type SystemLabel } from '../render/planets'
import { Presenter } from '../render/present'
import { SceneRenderer, type SceneState } from '../render/scene'
import type { BodyView } from '../render/view'
import { generateSystem, planetState, type Offset, type SystemSpec } from '../systems'
import { orbitOf, PAIR_STAGE_CODE, regimeOf, type Regime } from '../systems/binary'
import { pairDisplayOf, type PairDisplay } from '../systems/pairDisplay'
import { ringSpecFor } from '../surface/rings'
import { LabMorph } from './closeupMorph'

const RINGED = { seed: 21, planet: 4 }
const TEMPERATE = { seed: 32, planet: 2 }
const DEFAULT_MASS = 12
const STAR_ID = 1
const PAIR_ID_START = 1000
const PAIR_COMPANION_RATIO = 0.6
const REGIMES: readonly Regime[] = ['close', 'mid', 'wide']
const STAR_ART_BASE = 2
const STAR_ART_PER_LOG10_MASS = 0.5
const STOPS = ['system', 'family', 'close'] as const
type Stop = (typeof STOPS)[number]
const SAMPLE_LIMIT = 600
const LABEL_FONT = "12px 'Pixelify Sans', ui-monospace, Menlo, monospace"
const LABEL_COLOR = '#c0cbdc'
const FNV_OFFSET = 0x811c9dc5
const FNV_PRIME = 0x01000193

interface LabParams {
  sys: number
  planet: number
  moon: number
  stop: Stop
  t: number
  mass: number
  hold: boolean
  r: number | null
  pair: Regime | null
}

function parseParams(search: string): LabParams {
  const q = new URLSearchParams(search)
  const stopParam = q.get('stop')
  const stop: Stop = STOPS.find((s) => s === stopParam) ?? 'close'
  const preset = q.get('preset') === 'temperate' ? TEMPERATE : RINGED
  const rParam = q.get('r')
  const pairParam = q.get('pair')
  return {
    sys: Number(q.get('sys') ?? preset.seed),
    planet: Number(q.get('planet') ?? preset.planet),
    moon: Number(q.get('moon') ?? -1),
    stop,
    t: Number(q.get('t') ?? 0),
    mass: Number(q.get('mass') ?? DEFAULT_MASS),
    hold: q.get('hold') === '1',
    r: rParam === null ? null : Number(rParam),
    pair: REGIMES.find((regime) => regime === pairParam) ?? null,
  }
}

function labPairOf(seed: number, regime: Regime, mass: number): PairDisplay {
  for (let id = PAIR_ID_START; ; id++) {
    if (regimeOf(seed, id) !== regime) {
      continue
    }
    const pair = pairDisplayOf(seed, id, PAIR_STAGE_CODE.pair, mass, mass * PAIR_COMPANION_RATIO, orbitOf(seed, id).a0)
    if (pair !== null) {
      return pair
    }
  }
}

function focusHash(pixels: Uint8Array, width: number, cx: number, cy: number, r: number): number {
  let hash = FNV_OFFSET
  const reach = Math.ceil(r)
  for (let y = cy - reach; y <= cy + reach; y++) {
    for (let x = cx - reach; x <= cx + reach; x++) {
      if (x < 0 || y < 0 || x >= width || y >= pixels.length / width) {
        continue
      }
      hash = Math.imul(hash ^ pixels[y * width + x], FNV_PRIME) >>> 0
    }
  }
  return hash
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
  const pair = params.pair === null ? null : labPairOf(params.sys, params.pair, params.mass)
  const spec: SystemSpec = generateSystem(params.sys)
  const planetIndex = params.planet
  const planet = spec.planets[planetIndex]
  const moonIndex = params.stop === 'close' && params.moon >= 0 && params.moon < planet.moons.length ? params.moon : -1
  const planetBase = planetRadiusPx(planet.radiusEarth)
  const ring = ringSpecFor(planet, planetState(planet, params.mass).cls)
  const focusBase = moonIndex >= 0 ? moonBasePx(planetBase, planet.moons[moonIndex].radiusEarth, planet.radiusEarth) : planetBase

  const presenter = new Presenter(canvas)
  const scene = new SceneRenderer(1, 1, params.sys)
  scene.resolveSystem = () => spec
  const camera = new Camera()
  const rigs = new CloseRigs()
  const morph = new LabMorph(window.location.search)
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
  const offset: Offset = { dx: 0, dy: 0 }
  let zoom = 1
  let current: CloseScene | null = null
  const start = performance.now()

  const layout = (): void => {
    const size = presenter.resize(window.innerWidth, window.innerHeight)
    scene.resize(size.artW, size.artH)
    camera.setView(2 * Math.floor(size.artW / 2), 2 * Math.floor(size.artH / 2))
    view.radius = [starArtPx / camera.systemFrameZoom(spec)]
    zoom = zoomFor(params.stop, size.artW, size.artH)
  }

  const zoomFor = (stop: Stop, artW: number, artH: number): number => {
    if (params.r !== null && stop !== 'system') {
      return (params.r * Z0) / focusBase
    }
    if (stop === 'system') {
      return camera.systemFrameZoom(spec)
    }
    if (stop === 'family') {
      const outer = planet.moons.reduce((best, _m, j) => Math.max(best, moonWorldOrbit(spec, planetIndex, j)), 0)
      return familyZoom(planetBase, outer, artW, artH)
    }
    if (moonIndex >= 0) {
      return closeMaxZoom({ basePx: focusBase, ringOuter: 0 }, artW, artH)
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
    const t = params.hold ? params.t : params.t + (now - start) / 1000
    morph.tick(now)
    const close = params.stop === 'system' ? null : buildCloseScene(rigs, morph.apply({
      starId: STAR_ID,
      spec,
      starSeed: params.sys,
      planetIndex,
      moonIndex,
      mass: pair === null ? params.mass : pair.lightMass,
      zoom,
      time: t,
      viewW: camera.viewW,
      viewH: camera.viewH,
      pair,
    }))
    current = close
    if (params.stop === 'system') {
      offset.dx = 0
      offset.dy = 0
    } else if (moonIndex >= 0) {
      moonOffsetInto(offset, spec, planetIndex, moonIndex, t)
    } else {
      planetOffsetInto(offset, spec, planetIndex, t)
    }
    const pose = closeCameraPose(closeFrameFor(0, 0, offset, zoom, camera.viewW, camera.viewH))
    camera.place(pose.x, pose.y, zoom)
    const state: SceneState = {
      epoch: 'cosmos',
      time: t,
      realTime: t,
      showDarkMatter: false,
      systemTime: t,
      labelStarId: params.stop === 'system' ? STAR_ID : undefined,
      close: close ?? undefined,
    }
    rigs.beginFrame()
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
    suns: () => current?.suns.map((sun) => ({ x: Math.round(sun.x), y: Math.round(sun.y), mass: sun.mass, dwarf: sun.dwarf })) ?? [],
    medianDrawMs: () => median(drawMs),
    focus: () => {
      const a = current?.actors.find((actor) => actor.layer === 2 || actor.layer === 4)
      if (a === undefined) {
        return null
      }
      const cx = Math.round(a.sx)
      const cy = Math.round(a.sy)
      return {
        cx,
        cy,
        r: a.r,
        ready: a.rig?.ready ?? false,
        discIndex: a.rig?.discA ?? -1,
        hash: focusHash(scene.fb.pixels, scene.fb.width, cx, cy, a.r),
        actors: current?.actors.length ?? 0,
      }
    },
    centre: () => ({ x: camera.viewW / 2, y: camera.viewH / 2 }),
    morph: {
      key: (k: string) => morph.key(k),
      state: () => ({ ...morph.state }),
      view: () => {
        const rig = current?.actors.find((actor) => actor.layer === 2)?.rig
        const view = rig?.slot.morph ?? null
        return { step: view?.step ?? -1, cause: view?.cause ?? null, shown: rig?.slot.shownClass ?? null }
      },
    },
  }

  layout()
  window.addEventListener('resize', layout)
  requestAnimationFrame(frame)
}
