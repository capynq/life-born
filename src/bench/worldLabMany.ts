import { SPEED_LADDER } from '../speedLadder'
import { advance } from '../systems/civ/loop'
import { buildWorld, WORLD_CLASSES, type BuiltWorld } from '../systems/world/classes'
import { NONE } from '../systems/world/config'
import { createRun, FOUND_YEAR, type WorldRun } from '../systems/world/run'
import { owedSince, schedulePass, type Slot } from '../systems/world/schedule'
import { COUNTRY_RGB } from './worldLabGlobe'
import { ICONS } from './worldLabIcons'
import { rateText } from './worldLabText'
import { yearsPerSecond } from './worldLabControls'

/* Many worlds (W1b): N worlds on one clock, founded at staggered years, advanced by the lag scheduler (src/systems/world/schedule.ts) under a tick budget per pass, one pass a frame. Each tile is the world's map now; its bar is how far it lags behind the civ year (log scale, red while behind). Click a tile to watch it (kept current outside the budget). The numbers measure the scheduler's cost and fairness. Params: many=<worlds>, budget=<ticks per pass, default 4 as in design 2.3>, rate=<ladder index>. */

interface Tile {
  built: BuiltWorld
  run: WorldRun
  canvas: HTMLCanvasElement
  bar: HTMLElement
  caption: HTMLElement
  drawnTicks: number
  served: number
}

/* World i was founded (i + 1) x STAGGER years before the clock starts, so the worlds start spread over their arcs, each with its whole past to catch up; the clock then runs at the game's default rate. */
const STAGGER = 500e3
const DEFAULT_RATE = SPEED_LADDER.indexOf(1)
const SEA: readonly number[] = [18, 34, 62]
const BARE: readonly number[] = [52, 52, 58]
const WILD: readonly number[] = [92, 104, 84]
const STAGE_TEXT = ['Rising', 'Farms', 'Cities', 'Space', 'Stars', 'Home', 'Ended']

/* How far a world lags: the years from its oldest owed tick to the civ year (0 when current). */
function behind(t: Tile): number {
  const owed = owedSince(t.run.world, t.run.civ.civYear)
  return owed === Infinity ? 0 : t.run.civ.civYear - owed
}

function span(years: number): string {
  return years >= 1e6 ? `${(years / 1e6).toFixed(1)} Myr` : years >= 1e3 ? `${(years / 1e3).toFixed(1)} kyr` : `${Math.round(years)} yr`
}

function paint(tile: Tile): void {
  const { built, run } = tile
  const land = built.land
  const s = run.world
  const { cols, rows } = built.surface
  const ctx = tile.canvas.getContext('2d')
  if (ctx === null) {
    return
  }
  const img = ctx.createImageData(cols, rows)
  const d = img.data
  for (let cell = 0; cell < cols * rows; cell++) {
    const r = land.cellRegion[cell]
    let rgb = land.hab[cell] === 1 && land.habitable[r] === 1 ? WILD : built.input.water[cell] === 1 ? SEA : BARE
    if (land.hab[cell] === 1 && land.habitable[r] === 1 && s.owner[r] !== NONE) {
      rgb = COUNTRY_RGB[s.countries[s.owner[r]].colour]
    }
    if (s.sickAt[r] >= 0 && s.year - s.sickAt[r] < 6 && cell % 2 === 0) {
      rgb = ICONS.plague.rgb
    }
    if (s.hungerAt[r] >= 0 && s.fedAt[r] < 0 && Math.floor(cell / cols) % 2 === 0) {
      rgb = ICONS.famine.rgb
    }
    d[cell * 4] = rgb[0]
    d[cell * 4 + 1] = rgb[1]
    d[cell * 4 + 2] = rgb[2]
    d[cell * 4 + 3] = 255
  }
  for (const c of s.cities) {
    const o = land.site[c.region] * 4
    const v = c.diedAt >= 0 ? 120 : 255
    d[o] = v
    d[o + 1] = v
    d[o + 2] = c.diedAt >= 0 ? 110 : 235
  }
  ctx.putImageData(img, 0, 0)
  tile.drawnTicks = s.ticks
}

export function runManyWorlds(host: HTMLElement, params: URLSearchParams): void {
  const count = Math.max(1, Math.min(250, Number(params.get('many')) || 40))
  let budget = Math.max(1, Number(params.get('budget') ?? 4))
  let rate = Number(params.get('rate') ?? DEFAULT_RATE)
  let watched = -1
  const start = FOUND_YEAR + (count + 1) * STAGGER
  let year = start
  let playing = params.get('play') !== '0'
  const tiles: Tile[] = []
  const main = document.createElement('main')
  main.className = 'wl-many'
  const head = document.createElement('div')
  head.className = 'wl-many-head'
  const stats = document.createElement('pre')
  stats.className = 'wl-many-stats'
  const grid = document.createElement('div')
  grid.className = 'wl-many-grid'
  const buttons = document.createElement('div')
  buttons.className = 'wl-many-buttons'
  const play = document.createElement('button')
  play.className = 'wl-play'
  play.type = 'button'
  play.addEventListener('click', () => (playing = !playing))
  buttons.append(play)
  for (const b of [1, 4, 16, 64]) {
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'wl-chip'
    btn.textContent = `${b} ticks a pass`
    btn.addEventListener('click', () => (budget = b))
    buttons.append(btn)
  }
  const slower = document.createElement('button')
  slower.type = 'button'
  slower.className = 'wl-chip'
  slower.textContent = 'Slower'
  slower.addEventListener('click', () => (rate = Math.max(0, rate - 1)))
  const faster = document.createElement('button')
  faster.type = 'button'
  faster.className = 'wl-chip'
  faster.textContent = 'Faster'
  faster.addEventListener('click', () => (rate = Math.min(SPEED_LADDER.length - 1, rate + 1)))
  buttons.append(slower, faster)
  head.append(buttons, stats)
  main.append(head, grid)
  host.append(main)
  host.classList.add('wl-many-host')

  function addTile(i: number): void {
    const kind = WORLD_CLASSES[i % WORLD_CLASSES.length]
    const seed = 1 + Math.floor(i / WORLD_CLASSES.length) + 10 * (i % WORLD_CLASSES.length)
    const built = buildWorld(kind, 1000 + seed)
    const run = createRun(seed, built.land, kind.under, start - (i + 1) * STAGGER)
    const box = document.createElement('button')
    box.type = 'button'
    box.className = 'wl-tile'
    const canvas = document.createElement('canvas')
    canvas.width = built.surface.cols
    canvas.height = built.surface.rows
    const bar = document.createElement('i')
    bar.className = 'wl-tile-bar'
    const caption = document.createElement('span')
    caption.className = 'wl-tile-cap'
    box.append(canvas, bar, caption)
    box.addEventListener('click', () => (watched = watched === i ? -1 : i))
    grid.append(box)
    tiles.push({ built, run, canvas, bar, caption, drawnTicks: -1, served: 0 })
  }

  const passMs: number[] = []
  const passTicks: number[] = []
  let passes = 0
  let civMs = 0
  let last = performance.now()
  let statsAt = 0
  function frame(now: number): void {
    const dt = Math.min(0.1, (now - last) / 1000)
    last = now
    if (tiles.length < count) {
      addTile(tiles.length)
    } else if (playing) {
      year += yearsPerSecond(rate) * dt
    }
    const c0 = performance.now()
    for (const t of tiles) {
      if (Math.floor(year) > t.run.civ.civYear) {
        advance(t.run.civ, Math.floor(year))
      }
    }
    const c1 = performance.now()
    civMs = civMs * 0.95 + (c1 - c0) * 0.05
    const slots: Slot[] = tiles.map((t) => ({ world: t.run.world, land: t.run.land, limit: t.run.civ.civYear }))
    const before = tiles.map((t) => t.run.world.ticks)
    const t0 = performance.now()
    const res = schedulePass(slots, budget, watched)
    const t1 = performance.now()
    tiles.forEach((t, i) => (t.served += t.run.world.ticks - before[i]))
    passes++
    passMs.push(t1 - t0)
    passTicks.push(res.background + res.watched)
    if (passMs.length > 600) {
      passMs.shift()
      passTicks.shift()
    }
    tiles.forEach((t, i) => {
      const lag = behind(t)
      if (t.run.world.ticks !== t.drawnTicks) {
        paint(t)
      }
      t.bar.style.width = `${Math.min(100, (100 * Math.log10(1 + lag)) / 8)}%`
      t.bar.classList.toggle('wl-tile-ok', lag === 0)
      t.caption.textContent = `${t.built.kind.label} ${t.run.civ.seed} · ${STAGE_TEXT[Math.max(0, t.run.world.stage)] ?? ''}${i === watched ? ' · watched' : ''}`
      t.canvas.parentElement?.classList.toggle('wl-tile-watched', i === watched)
    })
    if (now - statsAt > 250) {
      statsAt = now
      const lags = tiles.map(behind)
      const sorted = passMs.slice().sort((a, b) => a - b)
      const mean = sorted.reduce((a, b) => a + b, 0) / Math.max(1, sorted.length)
      const p95 = sorted[Math.floor(sorted.length * 0.95)] ?? 0
      const ticks = passTicks.reduce((a, b) => a + b, 0) / Math.max(1, passTicks.length)
      const served = tiles.map((t) => t.served)
      play.textContent = playing ? 'Pause' : 'Play'
      stats.textContent = [
        `${tiles.length} worlds · ${rateText(yearsPerSecond(rate))} · ${budget} background ticks a pass · watched: ${watched < 0 ? 'none' : watched}`,
        `pass: ${mean.toFixed(3)} ms mean, ${p95.toFixed(3)} ms p95, ${ticks.toFixed(1)} ticks · ${(mean > 0 ? (mean * 1000) / Math.max(ticks, 1e-9) : 0).toFixed(1)} us a tick · civ models ${civMs.toFixed(2)} ms`,
        `behind: max ${span(Math.max(0, ...lags))}, mean ${span(lags.reduce((a, b) => a + b, 0) / Math.max(1, lags.length))}, current ${lags.filter((l) => l === 0).length}/${tiles.length} · ticks served per world: min ${Math.min(...served)}, max ${Math.max(...served)} · passes ${passes}`,
      ].join('\n')
    }
    requestAnimationFrame(frame)
  }

  Object.assign(window, {
    __worldLab: {
      many: () => {
        const lags = tiles.map(behind)
        const sorted = passMs.slice().sort((a, b) => a - b)
        return { worlds: tiles.length, budget, watched, year, passes, passMsMean: sorted.reduce((a, b) => a + b, 0) / Math.max(1, sorted.length), passMsP95: sorted[Math.floor(sorted.length * 0.95)] ?? 0, lagMax: Math.max(0, ...lags), lagMean: lags.reduce((a, b) => a + b, 0) / Math.max(1, lags.length), current: lags.filter((l) => l === 0).length, served: tiles.map((t) => t.served), stages: tiles.map((t) => t.run.world.stage) }
      },
      watch: (i: number) => (watched = i),
      setBudget: (b: number) => (budget = b),
      setRate: (i: number) => (rate = i),
      play: (on: boolean) => (playing = on),
    },
  })
  requestAnimationFrame(frame)
}
