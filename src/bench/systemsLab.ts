import { ART_SCALE } from '../config'
import { Bloom } from '../render/bloom'
import { drawPairSuns } from '../render/pairs'
import { Framebuffer } from '../render/framebuffer'
import { C } from '../render/palette'
import { drawSystem, drawSystemBack, drawSystemFront, placeLabels as placeSystemLabels, type SystemLabel } from '../render/planets'
import { Presenter } from '../render/present'
import { generateSystem, lightOfLum, planetState, systemOfStar, systemReachWorld, type SystemSpec } from '../systems'
import { orbitOf, regimeOf, PAIR_STAGE_CODE, type Regime } from '../systems/binary'
import { pairCardLine } from '../ui/describe'
import { companionRadius, pairDisplayOf, type PairDisplay } from '../systems/pairDisplay'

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
  pair?: PairDisplay
  starId?: number
}

const PAIR_LAB_SEED = 1
const PAIR_ID_START = 100
const PAIR_MASS_A = 18
const PAIR_MASS_B = 12
const PAIR_FIT = 0.42
const PAIR_RADIUS_PX = 2
const REGIMES: readonly Regime[] = ['close', 'mid', 'wide']

function pairRegimeParam(search: string): Regime | null {
  const raw = new URLSearchParams(search).get('pair')
  return REGIMES.find((regime) => regime === raw) ?? null
}

function pairExtent(spec: SystemSpec, pair: PairDisplay): number {
  return Math.max(systemReachWorld(spec), pair.regime === 'close' ? 0 : companionRadius(pair), 1e-6)
}

function pickPairs(regime: Regime): Pick[] {
  const picks: Pick[] = []
  for (let id = PAIR_ID_START; picks.length < CELLS; id++) {
    if (regimeOf(PAIR_LAB_SEED, id) !== regime) {
      continue
    }
    const orbit = orbitOf(PAIR_LAB_SEED, id)
    const pair = pairDisplayOf(PAIR_LAB_SEED, id, PAIR_STAGE_CODE.pair, PAIR_MASS_A, PAIR_MASS_B, orbit.a0)
    if (pair === null) {
      continue
    }
    picks.push({ spec: systemOfStar(PAIR_LAB_SEED, id), mass: PAIR_MASS_A + PAIR_MASS_B, pair, starId: id })
  }
  return picks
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
  if (pick.pair !== undefined) {
    const planets = pick.spec.planets.filter((p) => planetState(p, pick.mass).cls !== 'lava')
    return [pick.spec.designation, pairCardLine(pick.pair), `${planets.length} planets listed`].join('\n')
  }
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

  const pairRegime = pairRegimeParam(location.search)
  const picks = pairRegime === null ? pickSystems() : pickPairs(pairRegime)
  const cells: Cell[] = picks.map((pick) => {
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
    const size = presenter.resize(window.innerWidth, window.innerHeight)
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
      if (cell.pair !== undefined) {
        cell.ppw = (Math.min(cellW, cellH) * PAIR_FIT) / pairExtent(cell.spec, cell.pair)
      } else {
        const extent = Math.max(outerX(cell.spec) * KUIPER_OUTER_FACTOR, 1e-6)
        cell.ppw = (Math.min(cellW, cellH) * FIT_FRACTION) / extent
      }
      cell.caption.style.left = `${(cell.col * cellW + CAPTION_PAD_ART) * ART_SCALE}px`
      cell.caption.style.top = `${(cell.row * cellH + CAPTION_PAD_ART) * ART_SCALE}px`
    })
  }

  const drawPairCell = (cell: Cell, pair: PairDisplay, t: number): void => {
    const light = lightOfLum(pair.lum)
    drawSystemBack(fb, cell.cx, cell.cy, cell.ppw, cell.spec, light, 1, pair)
    drawPairSuns(fb, cell.cx, cell.cy, cell.ppw, pair, PAIR_RADIUS_PX, t, cell.starId ?? PAIR_ID_START, t, 1)
    const candidates: { label: SystemLabel; radius: number }[] = []
    drawSystemFront(fb, cell.cx, cell.cy, cell.ppw, cell.spec, light, t, 1, {
      emissive: true,
      labels: candidates,
      visibility: null,
      pair,
    })
    placeLabels(cell, placeSystemLabels(candidates))
  }

  const frame = (now: number): void => {
    const t = (now / 1000) * CLOCK_SPEED
    fb.clear(C.void)
    for (const cell of cells) {
      if (cell.pair !== undefined) {
        drawPairCell(cell, cell.pair, t)
        continue
      }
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
