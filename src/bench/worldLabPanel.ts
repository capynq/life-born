import { STAGE } from '../systems/civ/config'
import type { BuiltWorld } from '../systems/world/classes'
import { LOG } from '../systems/world/config'
import type { WorldState } from '../systems/world/types'
import { countryCss } from './worldLabGlobe'
import { agoText, nameOf, peopleText, sentence, yearsText } from './worldLabText'

/* The side panel: the year, the stage as pictures, a chart of countries and people, K and T, the countries and the log. Everything it shows is read from the model. */

const STAGE_ICONS: readonly { label: string; rgb: string; art: readonly string[] }[] = [
  { label: 'Minds rise', rgb: '#ff9a4a', art: ['....#....', '...###...', '..##.##..', '...###...', '..#####..', '.##...##.', '#.#...#.#', '.........', '#########'] },
  { label: 'Farms', rgb: '#d8d070', art: ['..#...#..', '.###.###.', '..#...#..', '..#...#..', '#########', '#.#.#.#.#', '#########', '#.#.#.#.#', '#########'] },
  { label: 'Cities', rgb: '#ffb060', art: ['......##.', '......##.', '.##...##.', '.##.####.', '.########', '#########', '#.#.#.#.#', '#########', '#########'] },
  { label: 'Space', rgb: '#e8f0ff', art: ['....#....', '...###...', '...#.#...', '...###...', '...###...', '..#####..', '.##.#.##.', '.#..#..#.', '...#.#...'] },
  { label: 'Stars', rgb: '#9fe0e6', art: ['....#....', '....#....', '...###...', '#########', '..#####..', '...###...', '..##.##..', '.##...##.', '.#.....#.'] },
  { label: 'Stay home', rgb: '#c8a0ff', art: ['.........', '...###...', '..#####..', '.#######.', '#########', '#.......#', '#.##.##.#', '#.##.##.#', '#########'] },
  { label: 'Ended', rgb: '#8a8478', art: ['.........', '.#.....#.', '.##...##.', '..##.##..', '...###...', '..##.##..', '.##...##.', '.#.....#.', '.........'] },
]

const ALARM = new Set<number>([LOG.warBegun, LOG.cityTaken, LOG.greatWar, LOG.civilWar, LOG.razed, LOG.plague, LOG.famine, LOG.fall, LOG.collapse, LOG.uprising])

export interface Sample {
  tick: number
  stage: number
  countries: number
  pop: number
}

export interface PanelInput {
  world: BuiltWorld
  state: WorldState
  sinceMinds: number
  found: number
  progress: number
  K: number
  T: number
  samples: readonly Sample[]
  hover: number
  onHover: (country: number) => void
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag)
  if (cls !== '') {
    e.className = cls
  }
  if (text !== '') {
    e.textContent = text
  }
  return e
}

function drawIcon(ctx: CanvasRenderingContext2D, art: readonly string[], x: number, y: number, px: number, rgb: string): void {
  ctx.fillStyle = rgb
  art.forEach((row, j) => {
    for (let i = 0; i < row.length; i++) {
      if (row[i] === '#') {
        ctx.fillRect(x + i * px, y + j * px, px, px)
      }
    }
  })
}

export class Panel {
  readonly root = el('aside', 'wl-panel')
  private readonly year = el('div', 'wl-year')
  private readonly yearUnit = el('div', 'wl-year-unit')
  private readonly strip = el('canvas', 'wl-strip')
  private readonly stripLabel = el('div', 'wl-strip-label')
  private readonly chart = el('canvas', 'wl-chart')
  private readonly kBar = el('i')
  private readonly tBar = el('i')
  private readonly kText = el('span', 'wl-num')
  private readonly tText = el('span', 'wl-num')
  private readonly counts = el('div', 'wl-counts')
  private readonly list = el('ul', 'wl-list')
  private readonly log = el('ol', 'wl-log')
  private listKey = ''
  private logKey = ''

  constructor() {
    const head = el('section', 'wl-time')
    head.append(this.year, this.yearUnit, this.strip, this.stripLabel)
    const chartBox = el('section', 'wl-chartbox')
    const legend = el('div', 'wl-legend')
    legend.innerHTML = '<span class="wl-key wl-key-c"></span>Countries <span class="wl-key wl-key-p"></span>People'
    chartBox.append(this.chart, legend)
    const vars = el('section', 'wl-vars')
    const kRow = el('div', 'wl-var')
    kRow.title = 'Cohesion K: high K pulls toward fewer, larger countries'
    kRow.append(el('span', 'wl-var-name', 'Cohesion'), Object.assign(el('b', 'wl-bar'), {}), this.kText)
    kRow.children[1].append(this.kBar)
    const tRow = el('div', 'wl-var')
    tRow.title = 'Tension T: high T means more wars'
    tRow.append(el('span', 'wl-var-name', 'Tension'), el('b', 'wl-bar wl-bar-t'), this.tText)
    tRow.children[1].append(this.tBar)
    vars.append(kRow, tRow)
    this.root.append(head, chartBox, vars, this.counts, this.list, this.log)
    this.strip.width = 7 * 30
    this.strip.height = 34
  }

  update(p: PanelInput): void {
    const s = p.state
    this.year.textContent = s.stage >= STAGE.settled && p.sinceMinds < 1e8 ? `${Math.floor(p.sinceMinds).toLocaleString('en-US')} years` : yearsText(Math.max(0, p.sinceMinds))
    this.yearUnit.textContent = 'since minds rose'
    this.drawStrip(s.stage, p.progress)
    this.drawChart(p.samples)
    this.kBar.style.width = `${Math.round(p.K * 100)}%`
    this.tBar.style.width = `${Math.round(p.T * 100)}%`
    this.kText.textContent = p.K.toFixed(2)
    this.tText.textContent = p.T.toFixed(2)
    const alive = s.countries.filter((c) => c.ended < 0)
    const cities = s.cities.filter((c) => c.diedAt < 0)
    const ruins = s.cities.length - cities.length
    const pop = s.pop.reduce((a, b) => a + b, 0)
    this.counts.innerHTML = ''
    for (const [n, label] of [
      [alive.length, alive.length === 1 ? 'country' : 'countries'],
      [cities.length, cities.length === 1 ? 'city' : 'cities'],
      [ruins, ruins === 1 ? 'ruin' : 'ruins'],
      [s.wars.length, s.wars.length === 1 ? 'war' : 'wars'],
    ] as [number, string][]) {
      const box = el('div', n > 0 && label.startsWith('war') ? 'wl-count wl-alarm' : 'wl-count')
      box.append(el('b', '', String(n)), el('span', '', label))
      this.counts.append(box)
    }
    this.counts.append(Object.assign(el('div', 'wl-people'), { textContent: `${peopleText(pop)} people` }))
    this.updateList(p, alive.map((c) => c.id))
    this.updateLog(p)
  }

  private drawStrip(stage: number, progress: number): void {
    const ctx = this.strip.getContext('2d')
    if (ctx === null) {
      return
    }
    ctx.clearRect(0, 0, this.strip.width, this.strip.height)
    const at = stage === STAGE.ended ? 6 : Math.max(0, stage)
    STAGE_ICONS.forEach((icon, k) => {
      const x = k * 30 + 2
      const on = k === at
      ctx.globalAlpha = on ? 1 : k < at ? 0.55 : 0.22
      drawIcon(ctx, icon.art, x, 2, 3, on ? icon.rgb : '#9fb0c8')
      if (on) {
        ctx.globalAlpha = 1
        ctx.fillStyle = '#3a4466'
        ctx.fillRect(x, 31, 27, 3)
        ctx.fillStyle = icon.rgb
        ctx.fillRect(x, 31, Math.round(27 * Math.min(1, progress)), 3)
      }
    })
    ctx.globalAlpha = 1
    this.stripLabel.textContent = STAGE_ICONS[at].label
  }

  private drawChart(samples: readonly Sample[]): void {
    const c = this.chart
    const w = c.clientWidth
    const h = c.clientHeight
    if (w === 0 || h === 0) {
      return
    }
    if (c.width !== w * 2 || c.height !== h * 2) {
      c.width = w * 2
      c.height = h * 2
    }
    const ctx = c.getContext('2d')
    if (ctx === null) {
      return
    }
    ctx.setTransform(2, 0, 0, 2, 0, 0)
    ctx.clearRect(0, 0, w, h)
    const n = samples.length
    if (n < 2) {
      return
    }
    const band = 4
    const plot = h - band - 2
    const maxPop = Math.max(...samples.map((s) => s.pop), 1e-6)
    const top = Math.log10(maxPop * 1.2)
    const bottom = top - 4
    const xOf = (i: number): number => (i / (n - 1)) * (w - 1)
    const stageRgb = STAGE_ICONS.map((i) => i.rgb)
    for (let i = 1; i < n; i++) {
      ctx.fillStyle = stageRgb[samples[i].stage === STAGE.ended ? 6 : Math.max(0, samples[i].stage)]
      ctx.globalAlpha = 0.7
      ctx.fillRect(xOf(i - 1), h - band, Math.max(1, xOf(i) - xOf(i - 1)), band)
    }
    ctx.globalAlpha = 1
    ctx.beginPath()
    ctx.moveTo(0, plot)
    samples.forEach((s, i) => {
      const v = s.pop > 0 ? Math.max(0, (Math.log10(s.pop) - bottom) / (top - bottom)) : 0
      ctx.lineTo(xOf(i), plot - v * (plot - 4))
    })
    ctx.lineTo(w - 1, plot)
    ctx.closePath()
    ctx.fillStyle = 'rgba(255, 196, 96, 0.28)'
    ctx.fill()
    const maxC = Math.max(4, ...samples.map((s) => s.countries))
    ctx.beginPath()
    samples.forEach((s, i) => {
      const y = plot - (s.countries / maxC) * (plot - 4)
      if (i === 0) {
        ctx.moveTo(xOf(i), y)
      } else {
        ctx.lineTo(xOf(i), plot - (samples[i - 1].countries / maxC) * (plot - 4))
        ctx.lineTo(xOf(i), y)
      }
    })
    ctx.strokeStyle = '#9fe0e6'
    ctx.lineWidth = 1.5
    ctx.stroke()
    ctx.fillStyle = '#9fb0c8'
    ctx.font = '11px "Atkinson Hyperlegible", system-ui, sans-serif'
    ctx.fillText(String(maxC), 2, 11)
  }

  private updateList(p: PanelInput, alive: number[]): void {
    const s = p.state
    const total = Math.max(1, alive.reduce((a, id) => a + s.countries[id].regions, 0))
    const key = `${p.hover}|${s.era}|${alive.map((id) => `${id}:${s.countries[id].regions}:${s.wars.some((w) => w.a === id || w.b === id) ? 1 : 0}`).join(',')}`
    if (key === this.listKey) {
      return
    }
    this.listKey = key
    this.list.innerHTML = ''
    const order = alive.slice().sort((a, b) => s.countries[b].regions - s.countries[a].regions || a - b)
    for (const id of order) {
      const c = s.countries[id]
      const li = el('li', id === p.hover ? 'wl-c wl-hot' : 'wl-c')
      const sw = el('i', 'wl-swatch')
      sw.style.background = countryCss(c.colour)
      const name = el('span', 'wl-cname', nameOf(s, id))
      const bar = el('b', 'wl-size')
      const fill = el('i')
      fill.style.width = `${Math.max(3, Math.round((c.regions / total) * 100))}%`
      fill.style.background = countryCss(c.colour)
      bar.append(fill)
      li.append(sw, name, bar)
      if (s.wars.some((w) => w.a === id || w.b === id)) {
        const sword = el('span', 'wl-sword')
        sword.title = 'At war'
        li.append(sword)
      }
      li.addEventListener('mouseenter', () => p.onHover(id))
      li.addEventListener('mouseleave', () => p.onHover(-1))
      this.list.append(li)
    }
  }

  private updateLog(p: PanelInput): void {
    const s = p.state
    const rows = s.log.slice(-7).reverse()
    const key = `${s.log.length}|${rows[0]?.[0] ?? -1}|${s.era}|${Math.floor(Math.log2(1 + p.found + p.sinceMinds - (rows[0]?.[0] ?? 0)))}`
    if (key === this.logKey) {
      return
    }
    this.logKey = key
    this.log.innerHTML = ''
    for (const row of rows) {
      const text = sentence(p.world, s, row)
      if (text === '') {
        continue
      }
      const li = el('li', ALARM.has(row[1]) ? 'wl-alarm' : '')
      li.append(el('span', 'wl-when', agoText(p.found + p.sinceMinds - row[0])), el('span', '', text))
      this.log.append(li)
    }
  }
}
