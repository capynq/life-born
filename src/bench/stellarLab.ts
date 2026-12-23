import { ART_SCALE } from '../config'
import { Camera } from '../render/camera'
import { effectsFor } from '../render/effects'
import { remnantBook } from '../render/remnantBook'
import { Presenter } from '../render/present'
import { SceneRenderer } from '../render/scene'
import { drawPairSuns } from '../render/pairs'
import { swarmedDiscs } from '../render/swarmSize'
import { drawSystemBack, drawSystemFront } from '../render/planets'
import type { BodyView } from '../render/view'
import { Flag, Kind } from '../sim/bodies'
import type { SimEvent } from '../engine/events'
import { PAIR_STAGE_CODE, regimeOf, type PairStageLabel, type Regime } from '../systems/binary'
import { companionRadius, pairDisplayOf, type PairDisplay } from '../systems/pairDisplay'
import { lightOfLum, systemOfStar, systemReachWorld, type SystemSpec } from '../systems'

interface Body {
  id: number
  kind: number
  mass: number
  radius: number
  flags: number
  life: number
}

type LoopKind = 'supernova' | 'haze' | 'typeIa' | 'nova' | 'tidal'

interface PairCell {
  regime: Regime
  stage: PairStageLabel
  mA: number
  mB: number
  sep: number
}

interface Sample {
  label: string
  body?: Body
  jet?: boolean
  loop?: LoopKind
  loopS?: number
  pair?: PairCell
}

const COLS = 5
const ROWS = 3
const LOOP_S = 5
const NOVA_LOOP_S = 9
const TIDAL_LOOP_S = 6
const JET_EVERY_S = 1.2
const JET_ANGLE = -0.7
const TIDAL_ANGLE = 0.5
const HOLE_RADIUS = 16
const LABEL_OFFSET = 26
const LAB_SEED = 1
const PAIR_ID_START = 100
const PAIR_SPAN = 0.3
const PAIR_HOLE_MASS = 100

const SAMPLES: readonly Sample[] = [
  { label: 'small star, 1 M', body: { id: 11, kind: Kind.Star, mass: 1, radius: 1, flags: 0, life: 0.1 } },
  { label: 'medium star, 12 M', body: { id: 12, kind: Kind.Star, mass: 12, radius: 2, flags: 0, life: 0.1 } },
  { label: 'big star, 150 M', body: { id: 13, kind: Kind.Star, mass: 150, radius: 3, flags: 0, life: 0.1 } },
  { label: 'red giant', body: { id: 14, kind: Kind.Star, mass: 3, radius: 1.2, flags: Flag.Giant, life: 0.9 } },
  { label: 'white dwarf', body: { id: 15, kind: Kind.WhiteDwarf, mass: 0.7, radius: 0.4, flags: 0, life: 0 } },
  { label: 'pulsar', body: { id: 16, kind: Kind.NeutronStar, mass: 1.4, radius: 0.5, flags: 0, life: 0 } },
  { label: 'black hole, jet', body: { id: 17, kind: Kind.BlackHole, mass: 40, radius: HOLE_RADIUS, flags: 0, life: 0 }, jet: true },
  { label: 'supernova (core collapse)', loop: 'supernova', loopS: LOOP_S },
  { label: 'Type Ia, same every time', loop: 'typeIa', loopS: LOOP_S },
  { label: 'planetary nebula', loop: 'haze', loopS: LOOP_S },
  { label: 'nova', loop: 'nova', loopS: NOVA_LOOP_S },
  { label: 'star torn apart', body: { id: 18, kind: Kind.BlackHole, mass: 40, radius: HOLE_RADIUS, flags: 0, life: 0 }, loop: 'tidal', loopS: TIDAL_LOOP_S },
  { label: 'close pair, 18 + 12 M', pair: { regime: 'close', stage: 'pair', mA: 18, mB: 12, sep: 0.06 } },
  { label: 'white dwarf + stream', pair: { regime: 'mid', stage: 'accreting', mA: 6, mB: 15, sep: 0 } },
  { label: 'wide pair, companion outside', pair: { regime: 'wide', stage: 'pair', mA: 18, mB: 12, sep: 0 } },
]

function starDied(id: number, x: number, y: number, supernova: boolean): SimEvent {
  return {
    type: 'starDied',
    time: 0,
    id,
    x,
    y,
    mass: 1,
    end: supernova ? 'neutronStar' : 'whiteDwarf',
    remnantId: id,
    ejectaMass: 0,
    supernova,
  }
}

function loopEvents(loop: LoopKind, id: number, x: number, y: number): SimEvent[] {
  switch (loop) {
    case 'supernova':
      return [starDied(id, x, y, true)]
    case 'haze':
      return [starDied(id, x, y, false)]
    case 'typeIa':
      return [{ type: 'typeIa', time: 0, id, x, y, core: 4 } as unknown as SimEvent]
    case 'nova':
      return [{ type: 'nova', time: 0, id, sysId: id, x, y, count: 1, core: 2.3 } as unknown as SimEvent]
    case 'tidal':
      return [{ type: 'blackHoleCapture', time: 0, holeId: id, starId: id + 1, x, y, mass: 1, angle: TIDAL_ANGLE, tidal: true } as unknown as SimEvent]
  }
}

function idForRegime(regime: Regime): number {
  for (let id = PAIR_ID_START; ; id++) {
    if (regimeOf(LAB_SEED, id) === regime) {
      return id
    }
  }
}

export function runStellarLab(): void {
  const canvas = document.getElementById('view')
  if (!(canvas instanceof HTMLCanvasElement)) {
    throw new Error('Life-Born: canvas element with id "view" was not found')
  }
  const presenter = new Presenter(canvas)
  const scene = new SceneRenderer(1, 1, LAB_SEED)
  const camera = new Camera()
  const captions = document.createElement('div')
  captions.style.cssText =
    'position:fixed;inset:0;pointer-events:none;font:12px ui-monospace,Menlo,monospace;color:#8b9bb4;'
  document.body.appendChild(captions)
  const labels = SAMPLES.map((sample) => {
    const el = document.createElement('div')
    el.textContent = sample.label
    el.style.cssText = 'position:absolute;transform:translateX(-50%);white-space:nowrap;'
    captions.appendChild(el)
    return el
  })

  const pairIds = new Map<Regime, number>()
  const pairOf = (cell: PairCell): PairDisplay => {
    if (!pairIds.has(cell.regime)) {
      pairIds.set(cell.regime, idForRegime(cell.regime))
    }
    const id = pairIds.get(cell.regime) ?? PAIR_ID_START
    const code = PAIR_STAGE_CODE[cell.stage]
    const display = pairDisplayOf(LAB_SEED, id, code, cell.mA, cell.mB, cell.sep)
    if (display === null) {
      throw new Error('Life-Born: stellar lab pair did not form')
    }
    return display
  }
  const specOf = (cell: PairCell): SystemSpec => systemOfStar(LAB_SEED, pairIds.get(cell.regime) ?? PAIR_ID_START)

  let view: BodyView = { count: 0, kind: new Uint8Array(0), x: new Float64Array(0), y: new Float64Array(0), radius: new Float32Array(0) }
  let artW = 1
  let artH = 1
  const cellOf = (index: number): { x: number; y: number } => ({
    x: ((index % COLS) + 0.5) * artW / COLS,
    y: (Math.floor(index / COLS) + 0.5) * artH / ROWS,
  })

  const layout = (): void => {
    const size = presenter.resize(window.innerWidth, window.innerHeight)
    artW = size.artW
    artH = size.artH
    scene.resize(artW, artH)
    camera.setView(artW, artH)
    const bodies = SAMPLES.map((sample, index) => ({ sample, index })).filter(({ sample }) => sample.body)
    const n = bodies.length
    const next = {
      count: n,
      kind: new Uint8Array(n),
      x: new Float64Array(n),
      y: new Float64Array(n),
      radius: new Float32Array(n),
      mass: new Float32Array(n),
      id: new Uint32Array(n),
      flags: new Uint8Array(n),
      life: new Float32Array(n),
    }
    bodies.forEach(({ sample, index }, i) => {
      const body = sample.body
      if (!body) {
        return
      }
      const cell = cellOf(index)
      next.kind[i] = body.kind
      next.x[i] = cell.x - artW / 2
      next.y[i] = cell.y - artH / 2
      next.radius[i] = body.radius
      next.mass[i] = body.mass
      next.id[i] = body.id
      next.flags[i] = body.flags
      next.life[i] = body.life
    })
    view = next
    SAMPLES.forEach((_, index) => {
      const cell = cellOf(index)
      const el = labels[index]
      el.style.left = `${cell.x * ART_SCALE}px`
      el.style.top = `${(cell.y + LABEL_OFFSET) * ART_SCALE}px`
    })
  }

  const nextLoop = SAMPLES.map(() => 0)
  const nextJet = SAMPLES.map(() => 0)

  const fire = (realTime: number): void => {
    SAMPLES.forEach((sample, index) => {
      const cell = cellOf(index)
      const x = cell.x - artW / 2
      const y = cell.y - artH / 2
      if (sample.jet && realTime >= nextJet[index]) {
        nextJet[index] = realTime + JET_EVERY_S
        const event: SimEvent = { type: 'blackHoleJet', time: 0, id: sample.body?.id ?? 0, x, y, angle: JET_ANGLE, mass: 1 }
        remnantBook.note(event, realTime)
      }
      if (sample.loop && realTime >= nextLoop[index]) {
        nextLoop[index] = realTime + (sample.loopS ?? LOOP_S)
        for (const event of loopEvents(sample.loop, sample.body?.id ?? 1000 + index, x, y)) {
          remnantBook.note(event, realTime)
          for (const effect of effectsFor(event, realTime, { fast: false, holeMass: PAIR_HOLE_MASS })) {
            scene.effects.add(effect)
          }
        }
      }
    })
  }

  const drawPairCells = (realTime: number): void => {
    SAMPLES.forEach((sample, index) => {
      if (sample.pair === undefined) {
        return
      }
      const pair = pairOf(sample.pair)
      const spec = specOf(sample.pair)
      const light = lightOfLum(pair.lum)
      const cell = cellOf(index)
      const extent = Math.max(systemReachWorld(spec), sample.pair.regime === 'close' ? 0 : companionRadius(pair), 1e-6)
      const ppw = (Math.min(artW / COLS, artH / ROWS) * PAIR_SPAN) / extent
      const t = realTime * 20
      const id = pairIds.get(sample.pair.regime) ?? PAIR_ID_START
      drawSystemBack(scene.fb, cell.x, cell.y, ppw, spec, light, t, 0, 1, pair)
      drawPairSuns(scene.fb, cell.x, cell.y, ppw, pair, swarmedDiscs(pair, ppw), undefined, realTime, id, t, 1)
      drawSystemFront(scene.fb, cell.x, cell.y, ppw, spec, light, t, 1, { emissive: true, names: null, discs: null, visibility: null, pair })
    })
  }

  const frame = (now: number): void => {
    const realTime = now / 1000
    fire(realTime)
    scene.draw(view, camera, { epoch: 'cosmos', time: realTime, realTime, showDarkMatter: false })
    drawPairCells(realTime)
    presenter.present(scene.fb, scene.bloom)
    requestAnimationFrame(frame)
  }

  layout()
  window.addEventListener('resize', layout)
  requestAnimationFrame(frame)
}
