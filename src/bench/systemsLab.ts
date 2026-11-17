import { ART_SCALE } from '../config'
import { Bloom } from '../render/bloom'
import { Framebuffer } from '../render/framebuffer'
import { C } from '../render/palette'
import { drawSystem, type SystemLabel } from '../render/planets'
import { Presenter } from '../render/present'
import { generateSystem, planetState, type SystemSpec } from '../systems'

const CLOCK_SPEED = 20
const COLS = 3
const ROWS = 2
const CELLS = COLS * ROWS
const MASSES = [3, 12, 30]
const SEED_SCAN_LIMIT = 5000
const MIN_PLANETS = 3
const MAX_OUTER_X = 8
const FIT_FRACTION = 0.4
const CAPTION_TOP_ART = 8
const CAPTION_PAD_ART = 2
const CAPTION_FONT = "12px 'Pixelify Sans', ui-monospace, Menlo, monospace"
const CAPTION_COLOR = '#8b9bb4'
const LABEL_COLOR = '#c0cbdc'
const KUIPER_OUTER_FACTOR = 2

interface Pick {
  spec: SystemSpec
  mass: number
}

interface Cell extends Pick {
  cx: number
  cy: number
  ppw: number
  col: number
  row: number
  caption: HTMLElement
  labels: HTMLElement[]
}

function outerX(spec: SystemSpec): number {
  return spec.planets.length > 0 ? spec.planets[spec.planets.length - 1].x : 0
}

function pickSystems(): Pick[] {
  const picks: Pick[] = []
  for (let seed = 1; seed <= SEED_SCAN_LIMIT && picks.length < CELLS; seed++) {
    const spec = generateSystem(seed)
    const mass = MASSES[picks.length % MASSES.length]
    if (spec.planets.length < MIN_PLANETS || outerX(spec) > MAX_OUTER_X) {
      continue
    }
    picks.push({ spec, mass })
  }
  return picks
}

function captionText(pick: Pick): string {
  const hz = pick.spec.planets.find((p) => planetState(p, pick.mass).inHabitableZone)
  return [
    pick.spec.designation,
    `star ${pick.mass} M | ${pick.spec.planets.length} planets`,
    hz ? `HZ planet: ${hz.name}` : 'HZ planet: none',
  ].join('\n')
}

export function runSystemsLab(): void {
  const canvas = document.getElementById('view')
  if (!(canvas instanceof HTMLCanvasElement)) {
    throw new Error('Life-Born: canvas element with id "view" was not found')
  }
  const presenter = new Presenter(canvas)
  const bloom = new Bloom()
  const fb = new Framebuffer(1, 1)

  const overlay = document.createElement('div')
  overlay.style.cssText = 'position:fixed;inset:0;pointer-events:none;overflow:hidden;'
  document.body.appendChild(overlay)

  const cells: Cell[] = pickSystems().map((pick) => {
    const caption = document.createElement('div')
    caption.style.cssText = `position:absolute;white-space:pre;font:${CAPTION_FONT};color:${CAPTION_COLOR};`
    caption.textContent = captionText(pick)
    overlay.appendChild(caption)
    return { ...pick, cx: 0, cy: 0, ppw: 1, col: 0, row: 0, caption, labels: [] }
  })

  const placeLabels = (cell: Cell, labels: SystemLabel[]): void => {
    labels.forEach((label, k) => {
      if (cell.labels.length <= k) {
        const el = document.createElement('div')
        el.style.cssText = `position:absolute;white-space:nowrap;font:${CAPTION_FONT};color:${LABEL_COLOR};`
        overlay.appendChild(el)
        cell.labels.push(el)
      }
      const el = cell.labels[k]
      el.textContent = label.text
      el.style.display = ''
      el.style.left = `${label.x * ART_SCALE}px`
      el.style.top = `${label.y * ART_SCALE}px`
    })
    for (let k = labels.length; k < cell.labels.length; k++) {
      cell.labels[k].style.display = 'none'
    }
  }

  const layout = (): void => {
    const size = presenter.resize(window.innerWidth, window.innerHeight, window.devicePixelRatio)
    const artW = size.artW
    const artH = size.artH
    fb.resize(artW, artH)
    const cellW = artW / COLS
    const cellH = artH / ROWS
    cells.forEach((cell, i) => {
      cell.col = i % COLS
      cell.row = Math.floor(i / COLS)
      cell.cx = (cell.col + 0.5) * cellW
      cell.cy = (cell.row + 0.5) * cellH + CAPTION_TOP_ART / 2
      const extent = Math.max(outerX(cell.spec) * KUIPER_OUTER_FACTOR, 1e-6)
      cell.ppw = (Math.min(cellW, cellH) * FIT_FRACTION) / extent
      cell.caption.style.left = `${(cell.col * cellW + CAPTION_PAD_ART) * ART_SCALE}px`
      cell.caption.style.top = `${(cell.row * cellH + CAPTION_PAD_ART) * ART_SCALE}px`
    })
  }

  const frame = (now: number): void => {
    const t = (now / 1000) * CLOCK_SPEED
    fb.clear(C.void)
    for (const cell of cells) {
      placeLabels(cell, drawSystem(fb, cell.cx, cell.cy, cell.ppw, cell.spec, cell.mass, t, { labels: true, emissive: true }))
    }
    bloom.process(fb, 1)
    presenter.present(fb, bloom)
    requestAnimationFrame(frame)
  }

  layout()
  window.addEventListener('resize', layout)
  requestAnimationFrame(frame)
}
