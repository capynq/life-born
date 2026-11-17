import { ART_SCALE } from '../config'
import { Camera } from '../render/camera'
import { effectsFor } from '../render/effects'
import { Presenter } from '../render/present'
import { SceneRenderer } from '../render/scene'
import type { BodyView } from '../render/view'
import { Flag, Kind } from '../sim/bodies'
import type { SimEvent } from '../engine/events'

interface Body {
  id: number
  kind: number
  mass: number
  radius: number
  flags: number
  life: number
}

interface Sample {
  label: string
  body?: Body
  jet?: boolean
  loop?: 'supernova' | 'haze'
}

const COLS = 3
const ROWS = 3
const LOOP_S = 5
const JET_EVERY_S = 1.2
const JET_ANGLE = -0.7
const LABEL_OFFSET = 26

const SAMPLES: readonly Sample[] = [
  { label: 'small star, 1 M', body: { id: 11, kind: Kind.Star, mass: 1, radius: 1, flags: 0, life: 0.1 } },
  { label: 'medium star, 12 M', body: { id: 12, kind: Kind.Star, mass: 12, radius: 2, flags: 0, life: 0.1 } },
  { label: 'big star, 150 M', body: { id: 13, kind: Kind.Star, mass: 150, radius: 3, flags: 0, life: 0.1 } },
  { label: 'red giant', body: { id: 14, kind: Kind.Star, mass: 3, radius: 1.2, flags: Flag.Giant, life: 0.9 } },
  { label: 'white dwarf', body: { id: 15, kind: Kind.WhiteDwarf, mass: 0.7, radius: 0.4, flags: 0, life: 0 } },
  { label: 'pulsar', body: { id: 16, kind: Kind.NeutronStar, mass: 1.4, radius: 0.5, flags: 0, life: 0 } },
  { label: 'black hole, jet', body: { id: 17, kind: Kind.BlackHole, mass: 40, radius: 3, flags: 0, life: 0 }, jet: true },
  { label: 'supernova', loop: 'supernova' },
  { label: 'planetary nebula', loop: 'haze' },
]

function starDied(x: number, y: number, supernova: boolean): SimEvent {
  return {
    type: 'starDied',
    time: 0,
    id: 0,
    x,
    y,
    mass: 1,
    end: supernova ? 'neutronStar' : 'whiteDwarf',
    remnantId: 0,
    ejectaMass: 0,
    supernova,
  }
}

export function runStellarLab(): void {
  const canvas = document.getElementById('view')
  if (!(canvas instanceof HTMLCanvasElement)) {
    throw new Error('Life-Born: canvas element with id "view" was not found')
  }
  const presenter = new Presenter(canvas)
  const scene = new SceneRenderer(1, 1, 1)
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

  let view: BodyView = { count: 0, kind: new Uint8Array(0), x: new Float64Array(0), y: new Float64Array(0), radius: new Float32Array(0) }
  let artW = 1
  let artH = 1
  const cellOf = (index: number): { x: number; y: number } => ({
    x: ((index % COLS) + 0.5) * artW / COLS,
    y: (Math.floor(index / COLS) + 0.5) * artH / ROWS,
  })

  const layout = (): void => {
    const size = presenter.resize(window.innerWidth, window.innerHeight, window.devicePixelRatio)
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
        for (const effect of effectsFor(event, realTime)) {
          scene.effects.add(effect)
        }
      }
      if (sample.loop && realTime >= nextLoop[index]) {
        nextLoop[index] = realTime + LOOP_S
        for (const effect of effectsFor(starDied(x, y, sample.loop === 'supernova'), realTime)) {
          scene.effects.add(effect)
        }
      }
    })
  }

  const frame = (now: number): void => {
    const realTime = now / 1000
    fire(realTime)
    scene.draw(view, camera, { epoch: 'cosmos', time: realTime, realTime, showDarkMatter: false })
    presenter.present(scene.fb, scene.bloom)
    requestAnimationFrame(frame)
  }

  layout()
  window.addEventListener('resize', layout)
  requestAnimationFrame(frame)
}
