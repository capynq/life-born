import { drawCloser, prepareCloser, resolveCloser } from '../render/closer/draw'
import { sampleCity } from '../render/closer/sample'
import { CAUSE, CAUSE_NAMES, FAMILY_NAMES, VIEW_H, VIEW_W, type CloserCity, type CloserSite } from '../render/closer/types'
import { ERA } from '../systems/world/config'
import { growthFilm, struckFilm } from './worldLabFilm'
import { PURPOSE_STYLE } from './worldLabMarks'
import { eraText } from './worldLabText'

/* Contact sheets of the Closer renderer (W2 owner gate): every cell is a real render with a small caption, so the whole vocabulary is judged in one look. sheet=families (style families x eras, with a ruins column), purposes (purposes x eras for one family, fam=<0..4>), ruins (causes x eras), night (day against night), gravity (heavy, normal, light), grow and struck (filmstrips from a real model run, cls and seed). */
interface Cell {
  city: CloserCity | null
  caption: string
  night?: number
  dim?: boolean
}

interface Sheet {
  title: string
  note: string
  cols: string[]
  rows: { head: string; cells: Cell[] }[]
}

const ERAS = [0, 1, 2, 3, 4, 5, 6, 7]
const SHORT = ['E0 Camps', 'E1 Villages', 'E2 Kingdoms', 'E3 Early modern', 'E4 Industrial', 'E5 Space age', 'E6 Interstellar', 'E7 Megastructure']
/* The era a purpose first appears in the model (cities.ts purposeWeights), and the last for a fortress. */
const PURPOSE_ERAS: readonly [number, number][] = [
  [1, 7],
  [1, 7],
  [1, 7],
  [2, 7],
  [1, 7],
  [2, 4],
  [4, 7],
  [4, 7],
  [5, 7],
]

function familiesSheet(): Sheet {
  return {
    title: 'Style families x eras',
    note: 'Each family is a capital on one fixed site. The last column is the E5 town after the Fall (E8, ruins).',
    cols: [...SHORT, 'E8 Ruins'],
    rows: FAMILY_NAMES.map((name, f) => ({
      head: name,
      cells: [...ERAS.map((e) => ({ city: sampleCity(f, e, 0), caption: `${name} · ${SHORT[e]}` })), { city: sampleCity(f, ERA.space, 0, { cause: CAUSE.fall, ruinAge: 5e6 }), caption: `${name} · ruins (the Fall)` }],
    })),
  }
}

function purposesSheet(fam: number): Sheet {
  const eras = [1, 2, 3, 4, 5, 6, 7]
  return {
    title: `Purposes x eras · ${FAMILY_NAMES[fam]}`,
    note: 'Dimmed cells: the model never gives that purpose in that era (cities.ts); drawn anyway to show the grammar.',
    cols: eras.map((e) => SHORT[e]),
    rows: PURPOSE_STYLE.map((p, k) => ({
      head: p.name,
      cells: eras.map((e) => ({ city: sampleCity(fam, e, k), caption: `${p.name} · ${SHORT[e]}`, dim: e < PURPOSE_ERAS[k][0] || e > PURPOSE_ERAS[k][1] })),
    })),
  }
}

function ruinsSheet(fam: number): Sheet {
  const causes = [CAUSE.none, CAUSE.faded, CAUSE.war, CAUSE.ended, CAUSE.starved, CAUSE.fall, CAUSE.plague, CAUSE.impact, CAUSE.drowned, CAUSE.iced, CAUSE.dried]
  const ruin = (e: number, c: number, own: boolean): CloserCity => {
    const city = sampleCity(fam, e, 0, c === CAUSE.none ? {} : { cause: c, ruinAge: [5e4, 5e4, 5e6, 5e6, 5e7, 5e7, 5e8, 5e8][e] * 0.2 })
    return own ? { ...city, site: ownGround(city.site, c) } : city
  }
  return {
    title: `Ruins by cause · ${FAMILY_NAMES[fam]}`,
    note: 'Impact is drawn by the renderer but not raised by the model. Ruins shown a fifth of the way through their ruin life. The last row stands each Industrial ruin on the ground its cause leaves (iced on frozen ground, dried on sand, drowned under a risen sea), as the game draws it.',
    cols: causes.map((c) => CAUSE_NAMES[c]),
    rows: [
      ...[ERA.kingdoms, ERA.industrial, ERA.interstellar].map((e) => ({ head: SHORT[e], cells: causes.map((c) => ({ city: ruin(e, c, false), caption: `${CAUSE_NAMES[c]} · ${SHORT[e]}` })) })),
      { head: `${SHORT[ERA.industrial]} · own ground`, cells: causes.map((c) => ({ city: ruin(ERA.industrial, c, true), caption: `${CAUSE_NAMES[c]} · ${SHORT[ERA.industrial]} · own ground` })) },
    ],
  }
}

function ownGround(site: CloserSite, cause: number): CloserSite {
  const own = { ...site, cold: site.cold.slice(), sand: site.sand.slice(), water: site.water.slice() }
  for (let i = 0; i < own.water.length; i++) {
    if (cause === CAUSE.iced) {
      own.cold[i] = 1
    } else if (cause === CAUSE.dried) {
      own.sand[i] = 1
      own.water[i] = Math.max(0, own.water[i] - 0.4)
    } else if (cause === CAUSE.drowned) {
      own.water[i] = Math.min(1, own.water[i] + 0.25)
    }
  }
  return own
}

function nightSheet(): Sheet {
  const eras = [ERA.villages, ERA.earlyModern, ERA.industrial, ERA.space, ERA.mega]
  return {
    title: 'Day against night',
    note: 'Night: lights are the bright thing (firelight, sodium, white, cyan, violet by era); one beacon per town is the brightest.',
    cols: eras.flatMap((e) => [`${SHORT[e]} · day`, 'night']),
    rows: FAMILY_NAMES.map((name, f) => ({ head: name, cells: eras.flatMap((e) => [0, 1].map((n) => ({ city: sampleCity(f, e, 0), caption: `${name} · ${SHORT[e]} · ${n ? 'night' : 'day'}`, night: n }))) })),
  }
}

function gravitySheet(): Sheet {
  const eras = [ERA.industrial, ERA.space, ERA.interstellar, ERA.mega]
  return {
    title: 'Gravity: heavy, normal, light (Riverstone)',
    note: 'Heavy worlds (2.5 Earth masses or more) build at 0.6 of the height, broad and stepped; light worlds (0.5 or less) at 1.4, thin spires.',
    cols: eras.map((e) => SHORT[e]),
    rows: [
      [0.6, 'Heavy'],
      [1, 'Normal'],
      [1.4, 'Light'],
    ].map(([g, name]) => ({ head: String(name), cells: eras.map((e) => ({ city: sampleCity(0, e, 0, { gravity: Number(g) }), caption: `${name} · ${SHORT[e]}` })) })),
  }
}

function filmSheet(kind: 'grow' | 'struck', cls: string, seed: number): Sheet {
  const frames = kind === 'grow' ? growthFilm(cls, seed) : struckFilm(cls, seed)
  const per = 6
  const rows: Sheet['rows'] = []
  for (let i = 0; i < frames.length; i += per) {
    rows.push({ head: '', cells: frames.slice(i, i + per).map((f) => ({ city: f.city, caption: `${f.caption} · ${eraText(f.city.eraNow)} · size ${f.city.size.toPrecision(2)}` })) })
  }
  return {
    title: kind === 'grow' ? `One town through every era · ${cls} seed ${seed}` : `Struck and resettled · ${cls} seed ${seed}`,
    note: frames.length === 0 ? 'No town on this world was struck and built over: try another seed.' : 'Frames from a full run of the real model: the Closer record of one site at chosen ticks.',
    cols: [],
    rows,
  }
}

function cellCanvas(cell: Cell, zoom: number): HTMLElement {
  const fig = document.createElement('figure')
  fig.className = 'wl-sheet-cell'
  const canvas = document.createElement('canvas')
  canvas.width = VIEW_W
  canvas.height = VIEW_H
  canvas.style.width = `${VIEW_W * zoom}px`
  canvas.style.height = `${VIEW_H * zoom}px`
  if (cell.city !== null) {
    const ctx = canvas.getContext('2d') as CanvasRenderingContext2D
    const image = ctx.createImageData(VIEW_W, VIEW_H)
    const scene = prepareCloser(cell.city)
    drawCloser(scene, cell.city, 3.3)
    resolveCloser(scene, cell.city, cell.night ?? 0, image.data)
    ctx.putImageData(image, 0, 0)
  }
  if (cell.dim === true) {
    fig.classList.add('wl-sheet-dim')
  }
  const cap = document.createElement('figcaption')
  cap.textContent = cell.caption
  fig.append(canvas, cap)
  return fig
}

export function runSheet(host: HTMLElement, params: URLSearchParams): void {
  const which = params.get('sheet') ?? 'families'
  const fam = Math.max(0, Math.min(4, Number(params.get('fam') ?? 0)))
  const zoom = Math.max(1, Math.min(4, Number(params.get('zoom') ?? 1)))
  const cls = params.get('cls') ?? 'temperate'
  const seed = Number(params.get('seed') ?? 3)
  const sheet = which === 'purposes' ? purposesSheet(fam) : which === 'ruins' ? ruinsSheet(fam) : which === 'night' ? nightSheet() : which === 'gravity' ? gravitySheet() : which === 'grow' || which === 'struck' ? filmSheet(which, cls, seed) : familiesSheet()
  host.className = 'wl-sheet'
  const h = document.createElement('h1')
  h.textContent = sheet.title
  const note = document.createElement('p')
  note.textContent = sheet.note
  const grid = document.createElement('div')
  grid.className = 'wl-sheet-grid'
  const width = Math.max(sheet.cols.length, ...sheet.rows.map((r) => r.cells.length))
  grid.style.gridTemplateColumns = `auto repeat(${width}, ${VIEW_W * zoom}px)`
  if (sheet.cols.length > 0) {
    grid.append(document.createElement('div'), ...sheet.cols.map((c) => Object.assign(document.createElement('div'), { className: 'wl-sheet-col', textContent: c })))
  }
  for (const row of sheet.rows) {
    grid.append(Object.assign(document.createElement('div'), { className: 'wl-sheet-row', textContent: row.head }))
    for (const cell of row.cells) {
      grid.append(cellCanvas(cell, zoom))
    }
    for (let k = row.cells.length; k < width; k++) {
      grid.append(document.createElement('div'))
    }
  }
  host.append(h, note, grid)
  Object.assign(window, { __worldLab: { sheet: which, cells: sheet.rows.reduce((n, r) => n + r.cells.length, 0), ready: true } })
}
