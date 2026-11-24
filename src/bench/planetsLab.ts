import { ART_SCALE } from '../config'
import { Bloom } from '../render/bloom'
import { drawGlobe } from '../render/globe'
import { Framebuffer } from '../render/framebuffer'
import { C } from '../render/palette'
import { Presenter } from '../render/present'
import { axialTiltRad, dayLength, generateClimate, generateSurface, planetSeed, representativeTempK, sampleClassOf, samplePlanet } from '../surface'
import type { PlanetClass } from '../systems/types'

const COLS = 4
const ROWS = 4
const MAX_RADIUS = 48
const SPEED = 24
const SEASON_SECONDS = 30
const GAME_SPEED = 3
const TAU = 2 * Math.PI
const LIGHT = { x: -1, y: 0 }
const CLASS_ORDER: readonly PlanetClass[] = [
  'temperate',
  'ocean',
  'desert',
  'frozen',
  'lava',
  'super-earth',
  'gas-giant',
  'ice-giant',
  'barren',
  'greenhouse',
  'frozen',
  'desert',
  'sub-neptune',
  'hot-jupiter',
  'icy-ocean',
]

interface Cell {
  cls: PlanetClass
  seed: number
  starSeed: number
  day: number
  label: HTMLDivElement
}

export function runPlanetsLab(): void {
  const canvas = document.getElementById('view')
  if (!(canvas instanceof HTMLCanvasElement)) {
    throw new Error('Life-Born: canvas element with id "view" was not found')
  }
  const presenter = new Presenter(canvas)
  const bloom = new Bloom(4)
  const fb = new Framebuffer(1, 1)
  const captions = document.createElement('div')
  captions.style.cssText =
    'position:fixed;inset:0;pointer-events:none;font:12px ui-monospace,Menlo,monospace;color:#8b9bb4;'
  document.body.appendChild(captions)
  const hint = document.createElement('div')
  hint.textContent = 'R: new seeds'
  hint.style.cssText =
    'position:fixed;left:12px;top:8px;font:12px ui-monospace,Menlo,monospace;color:#5a6888;pointer-events:none;'
  document.body.appendChild(hint)

  let generation = 0
  const cells: Cell[] = CLASS_ORDER.map((cls, index) => {
    const label = document.createElement('div')
    label.style.cssText = 'position:absolute;transform:translateX(-50%);white-space:nowrap;text-align:center;'
    captions.appendChild(label)
    return { cls, label, ...seedCell(index) }
  })

  let artW = 1
  let artH = 1
  let radius = MAX_RADIUS
  function seedCell(index: number): { seed: number; starSeed: number; day: number } {
    const starSeed = (Math.imul(generation + 1, 0x9e3779b1) ^ Math.imul(index + 1, 0x85ebca6b)) >>> 0
    const seed = planetSeed(starSeed, index)
    const spec = samplePlanet(CLASS_ORDER[index], seed)
    return { seed, starSeed, day: dayLength(spec, seed) }
  }

  function regenerate(): void {
    generation++
    cells.forEach((cell, index) => {
      Object.assign(cell, seedCell(index))
    })
    relabel()
  }

  function cellCenter(index: number): { x: number; y: number } {
    return {
      x: ((index % COLS) + 0.5) * (artW / COLS),
      y: (Math.floor(index / COLS) + 0.5) * (artH / ROWS),
    }
  }

  function relabel(): void {
    cells.forEach((cell, index) => {
      const c = cellCenter(index)
      cell.label.textContent = `${sampleClassOf(cell.cls, cell.seed)} / seed ${cell.seed.toString(16)}`
      cell.label.style.left = `${c.x * ART_SCALE}px`
      cell.label.style.top = `${(c.y + radius + 4) * ART_SCALE}px`
    })
  }

  function layout(): void {
    const size = presenter.resize(window.innerWidth, window.innerHeight)
    artW = size.artW
    artH = size.artH
    fb.resize(artW, artH)
    radius = Math.max(8, Math.min(MAX_RADIUS, Math.floor(Math.min(artW / COLS, artH / ROWS) / 2) - 14))
    relabel()
  }

  function frame(now: number): void {
    const t = now / 1000
    fb.clear(C.void)
    cells.forEach((cell, index) => {
      const c = cellCenter(index)
      const planet = samplePlanet(cell.cls, cell.seed)
      const surface = generateSurface(planet, cell.cls, cell.seed)
      const season = (t / SEASON_SECONDS) % 1
      const tilt = axialTiltRad(cell.seed)
      const climate = generateClimate(surface, planet, representativeTempK(cell.cls), season, tilt)
      const rotation = ((t * TAU) / cell.day) * SPEED
      drawGlobe(
        fb,
        fb.emissive,
        c.x,
        c.y,
        radius,
        surface,
        {
          rotation,
          lightDir: LIGHT,
          axialTilt: tilt,
          season,
          clouds: true,
          gameTime: t * GAME_SPEED,
          dayLength: cell.day,
        },
        climate,
      )
    })
    bloom.process(fb, 1)
    presenter.present(fb, bloom)
    requestAnimationFrame(frame)
  }

  window.addEventListener('keydown', (event) => {
    if (event.key === 'r' || event.key === 'R') {
      regenerate()
    }
  })
  layout()
  window.addEventListener('resize', layout)
  requestAnimationFrame(frame)
}
