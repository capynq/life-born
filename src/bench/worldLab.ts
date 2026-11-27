import '@fontsource/atkinson-hyperlegible/400.css'
import '@fontsource/pixelify-sans/400.css'
import './worldLab.css'
import { ART_SCALE } from '../config'
import { SPEED_LADDER } from '../speedLadder'
import { STAGE } from '../systems/civ/config'
import { advance } from '../systems/civ/loop'
import { buildWorld, classById, type BuiltWorld } from '../systems/world/classes'
import { createRun, type WorldRun } from '../systems/world/run'
import { WAR_KIND } from '../systems/world/config'
import { COL, varsAt } from '../systems/world/script'
import { advanceWorld } from '../systems/world/tick'
import { frontRegions } from '../systems/world/wars'
import type { CivVars } from '../systems/world/types'
import { Controls, DEFAULT_RATE, yearsPerSecond } from './worldLabControls'
import { GlobeView, type View } from './worldLabGlobe'
import { Labels } from './worldLabLabels'
import { Legend } from './worldLabLegend'
import { runManyWorlds } from './worldLabMany'
import { eventsOf } from './worldLabMarks'
import { Panel, type Sample } from './worldLabPanel'
import { Scrubber } from './worldLabScrub'
import { eraText, nameOf, sentence, yearsText } from './worldLabText'
import { liveView, pastAt, pastList, pastView, type WorldView } from './worldLabView'

/* The world lab (LB-124 W1a): one civ of the real pure civ model on one world, its countries and cities on the game's own globe. Between ticks only the lights flicker and the fronts pulse; every shape on the globe is model state. */

const PACE: Record<number, number> = {
  [STAGE.rising]: SPEED_LADDER.indexOf(0.25),
  [STAGE.settled]: 2,
  [STAGE.worldwide]: 1,
  [STAGE.spacefaring]: 2,
  [STAGE.starfaring]: SPEED_LADDER.indexOf(4),
  [STAGE.inward]: SPEED_LADDER.indexOf(4),
}
/* Their pace slows to 10 yr/s while a plague, a famine, a great or civil war, or the first century after a Fall runs: these last 5 to 30 years, under a second at the stage's pace (W1b pace table). Border wars do not slow it; in the farming age one is nearly always on. */
const EVENT_RATE = 1
const FALL_SLOW_YEARS = 100

function eventful(w: WorldRun['world']): boolean {
  return w.blights.length > 0 || w.wars.some((x) => x.kind !== WAR_KIND.border) || (w.fallAt >= 0 && w.year - w.fallAt < FALL_SLOW_YEARS)
}

const MAX_TICKS_PER_FRAME = 4000
const MAX_SAMPLES = 1200
const STILL = matchMedia('(prefers-reduced-motion: reduce)').matches

interface Lab {
  cls: string
  seed: number
  built: BuiltWorld
  run: WorldRun
  year: number
  rate: number
  follow: boolean
  playing: boolean
  view: View
  zoom: number
  hover: number
  samples: Sample[]
  frames: number
  /* The snapshot shown by the look-back scrubber, or null for now. */
  past: number | null
}

const params = new URLSearchParams(location.search)
const vars: CivVars = { stage: 0, progress: 0, cover: 0, K: 0, T: 0, era: 0, pattern: -1 }

function faceAngle(built: BuiltWorld, region: number): number {
  const cell = built.land.site[region]
  return -Math.PI + (((cell % built.surface.cols) + 0.5) * 2 * Math.PI) / built.surface.cols - Math.PI / 2
}

function freshRun(cls: string, seed: number): { built: BuiltWorld; run: WorldRun } {
  const built = buildWorld(classById(cls), 1000 + seed)
  return { built, run: createRun(seed, built.land, built.kind.under) }
}

export function runWorldLab(): void {
  const host = document.getElementById('lab') as HTMLElement
  if (params.get('many') !== null) {
    runManyWorlds(host, params)
    return
  }
  const first = freshRun(params.get('cls') ?? 'temperate', Number(params.get('seed') ?? 2))
  const lab: Lab = {
    cls: first.built.kind.id,
    seed: Number(params.get('seed') ?? 2),
    built: first.built,
    run: first.run,
    year: first.run.found,
    rate: PACE[STAGE.rising],
    follow: params.get('rate') === null,
    playing: params.get('play') !== '0',
    view: (params.get('view') as View | null) ?? 'countries',
    zoom: Number(params.get('zoom') ?? 1),
    hover: -1,
    samples: [],
    frames: 0,
    past: null,
  }
  if (params.get('rate') !== null) {
    lab.rate = Number(params.get('rate'))
  }
  const globe = new GlobeView()
  const stage = document.createElement('div')
  stage.className = 'wl-stage'
  const canvas = document.createElement('canvas')
  canvas.className = 'wl-canvas'
  const labels = new Labels()
  const legend = new Legend()
  stage.append(canvas, labels.root, legend.root)
  const scrubber = new Scrubber({ onPick: (i) => (lab.past = i) })
  const panel = new Panel()
  const controls = new Controls({
    onClass: (id) => reset(id, lab.seed),
    onSeed: (seed) => reset(lab.cls, seed),
    onView: (v) => (lab.view = v),
    onPlay: () => (lab.playing = !lab.playing),
    onRate: (i) => {
      lab.rate = i
      lab.follow = false
    },
    onTheirPace: () => (lab.follow = true),
    onDefault: () => {
      lab.rate = DEFAULT_RATE
      lab.follow = false
    },
    onJump: (target) => jump(target),
  })
  const main = document.createElement('main')
  main.className = 'wl-main'
  main.append(controls.top, stage, scrubber.root, controls.bottom)
  host.append(main, panel.root)
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D
  let image: ImageData | null = null

  function reset(cls: string, seed: number): void {
    const next = freshRun(cls, seed)
    Object.assign(lab, { cls: next.built.kind.id, seed, built: next.built, run: next.run, year: next.run.found, samples: [], hover: -1, past: null })
  }

  function catchUp(): void {
    const run = lab.run
    const to = Math.floor(lab.year)
    if (to > run.civ.civYear) {
      advance(run.civ, to)
    }
    const limit = Math.min(run.civ.civYear, to + 1)
    for (let k = 0; k < MAX_TICKS_PER_FRAME && advanceWorld(run.world, run.land, limit, 1) === 1; k++) {
      const w = run.world
      let pop = 0
      for (const p of w.pop) {
        pop += p
      }
      lab.samples.push({ tick: w.ticks, stage: w.stage, countries: w.countries.filter((c) => c.ended < 0).length, pop })
    }
    if (lab.samples.length > MAX_SAMPLES) {
      lab.samples = lab.samples.filter((_, i) => i % 2 === 0)
    }
  }

  function jump(target: number): void {
    if (lab.run.world.stage >= target && lab.run.world.stage !== STAGE.ended) {
      reset(lab.cls, lab.seed)
    }
    const run = lab.run
    for (let guard = 0; guard < 400; guard++) {
      const row = run.rows.find((r) => r[COL.stage] >= target)
      if (row !== undefined) {
        lab.year = row[COL.year] + 1
        break
      }
      advance(run.civ, run.civ.civYear + 1e5)
    }
    catchUp()
    lab.follow = true
  }

  function layout(): void {
    const w = Math.max(60, Math.floor(stage.clientWidth / ART_SCALE))
    const h = Math.max(60, Math.floor(stage.clientHeight / ART_SCALE))
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w
      canvas.height = h
      globe.resize(w, h)
      image = ctx.createImageData(w, h)
    }
    globe.cx = w / 2
    globe.cy = h / 2
    globe.R = Math.floor(Math.min(w, h) * 0.43 * lab.zoom)
  }

  function viewNow(): WorldView {
    const s = lab.run.world
    const snap = lab.past === null ? undefined : pastAt(s, lab.past)
    return snap === undefined ? liveView(s, lab.built.land, Math.max(s.year, Math.min(lab.year, s.year + 2 * Math.max(1, s.gridStep)))) : pastView(s, snap)
  }

  let last = performance.now()
  let drag: number | null = null
  let panelAt = 0
  let spin = params.get('spin') !== '0'
  function frame(now: number): void {
    const dt = Math.min(0.1, (now - last) / 1000)
    last = now
    const w = lab.run.world
    if (lab.follow) {
      lab.rate = PACE[w.stage] ?? DEFAULT_RATE
      if (w.stage >= STAGE.settled && w.stage <= STAGE.spacefaring && eventful(w)) {
        lab.rate = Math.min(lab.rate, EVENT_RATE)
      }
    }
    if (lab.playing && w.stage !== STAGE.ended) {
      lab.year += yearsPerSecond(lab.rate) * dt
    }
    catchUp()
    if (drag === null && !STILL && spin) {
      globe.rot += dt * 0.05
    }
    layout()
    const time = STILL ? 0 : now / 1000
    const view = viewNow()
    const live = lab.past === null ? lab.run.world : null
    globe.render(lab.built, view, { hoverCountry: lab.hover, time, view: lab.view }, live)
    if (image !== null) {
      image.data.set(globe.bytes)
      ctx.putImageData(image, 0, 0)
    }
    labels.update(globe, lab.built, w.seed, w.civ, view, lab.view, ART_SCALE, lab.hover)
    legend.update(eventsOf(view, live))
    const pastText = lab.past === null ? 'Now' : `${yearsText(Math.max(0, view.year - lab.run.found))} · ${eraText(view.era)}`
    scrubber.sync(w, lab.past, pastText)
    if (lab.past === null) {
      delete panel.root.dataset.past
    } else {
      panel.root.dataset.past = pastText
    }
    if (now - panelAt > 120) {
      panelAt = now
      const s = lab.run.world
      if (s.row.length > 0) {
        varsAt(s.row, Math.max(s.year, s.row[COL.year]), vars)
      }
      panel.update({ world: lab.built, state: s, sinceMinds: lab.year - lab.run.found, found: lab.run.found, progress: vars.progress, K: vars.K, T: vars.T, samples: lab.samples, hover: lab.hover, onHover: (c) => (lab.hover = c) })
      controls.sync(lab.cls, lab.seed, lab.view, lab.playing, lab.rate, lab.follow)
    }
    lab.frames++
    requestAnimationFrame(frame)
  }

  canvas.addEventListener('pointerdown', (e) => {
    drag = e.clientX
    canvas.setPointerCapture(e.pointerId)
  })
  canvas.addEventListener('pointermove', (e) => {
    if (drag !== null) {
      globe.rot -= ((e.clientX - drag) / ART_SCALE / Math.max(20, globe.R)) * 1.2
      drag = e.clientX
      return
    }
    const r = canvas.getBoundingClientRect()
    const cell = globe.pick((e.clientX - r.left) / ART_SCALE, (e.clientY - r.top) / ART_SCALE)
    const land = lab.built.land
    const region = cell >= 0 && land.hab[cell] === 1 ? land.cellRegion[cell] : -1
    const owner = region >= 0 && land.habitable[region] === 1 ? lab.run.world.owner[region] : 255
    lab.hover = owner === 255 ? -1 : owner
  })
  canvas.addEventListener('pointerup', () => (drag = null))
  canvas.addEventListener('pointerleave', () => {
    drag = null
    lab.hover = -1
  })
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault()
      lab.zoom = Math.min(3, Math.max(0.6, lab.zoom * Math.exp(-e.deltaY * 0.0015)))
    },
    { passive: false },
  )

  const jumpTo = params.get('jump')
  if (jumpTo !== null) {
    jump(Number(jumpTo))
  }
  const at = params.get('years')
  if (at !== null) {
    lab.year = lab.run.found + Number(at)
    catchUp()
  }

  Object.assign(window, {
    __worldLab: {
      state: () => {
        const s = lab.run.world
        const v = s.row.length > 0 ? varsAt(s.row, Math.max(s.year, s.row[COL.year]), { ...vars }) : vars
        return { cls: lab.cls, seed: lab.seed, view: lab.view, year: lab.year, sinceMinds: lab.year - lab.run.found, worldYear: s.year, ticks: s.ticks, stage: s.stage, era: s.era, yearsPerSecond: yearsPerSecond(lab.rate), follow: lab.follow, countries: s.countries.filter((c) => c.ended < 0).length, cities: s.cities.filter((c) => c.diedAt < 0).length, ruins: s.cities.filter((c) => c.diedAt >= 0).length, wars: s.wars.length, pop: s.pop.reduce((a, b) => a + b, 0), K: v.K, T: v.T, frames: lab.frames }
      },
      countries: () => lab.run.world.countries.filter((c) => c.ended < 0).map((c) => ({ id: c.id, name: nameOf(lab.run.world, c.id), regions: c.regions, atWar: lab.run.world.wars.some((w) => w.a === c.id || w.b === c.id) })),
      wars: () => lab.run.world.wars.map((w) => ({ ...w })),
      log: () => lab.run.world.log.map((r) => sentence(lab.built, lab.run.world, r)),
      setView: (v: View) => (lab.view = v),
      setClass: (id: string) => reset(id, lab.seed),
      setSeed: (seed: number) => reset(lab.cls, seed),
      jump,
      play: (on: boolean) => (lab.playing = on),
      setRate: (i: number) => {
        lab.rate = i
        lab.follow = false
      },
      theirPace: () => (lab.follow = true),
      advanceTo: (sinceMinds: number) => {
        lab.year = lab.run.found + sinceMinds
        catchUp()
      },
      advanceBy: (years: number) => {
        lab.year += years
        catchUp()
      },
      rotate: (rad: number) => (globe.rot = rad),
      spin: (on: boolean) => (spin = on),
      face: (region: number) => (globe.rot = faceAngle(lab.built, region)),
      faceRuin: () => {
        const ruin = lab.run.world.cities.filter((c) => c.diedAt >= 0).at(-1)
        if (ruin !== undefined) {
          globe.rot = faceAngle(lab.built, ruin.region)
        }
        return ruin?.region ?? -1
      },
      faceWar: () => {
        const war = lab.run.world.wars.at(0)
        const land = lab.built.land
        const s = lab.run.world
        const big = s.countries.filter((c) => c.ended < 0).sort((x, y) => y.regions - x.regions)[0]
        const side = war?.a ?? big?.id ?? -1
        const marks = new Uint8Array(land.habitable.length)
        frontRegions(s, land, marks)
        const front = war === undefined ? undefined : land.habList.find((r) => marks[r] === 1 && s.owner[r] === war.a)
        const at = front ?? land.habList.find((r) => s.owner[r] === side) ?? land.habList[0] ?? 0
        globe.rot = faceAngle(lab.built, at)
        return at
      },
      zoom: (z: number) => (lab.zoom = z),
      hover: (c: number) => (lab.hover = c),
      lookBack: (index: number | null) => (lab.past = index),
      past: () => pastList(lab.run.world),
      events: () => [...eventsOf(viewNow(), lab.past === null ? lab.run.world : null).entries()],
      blights: () => lab.run.world.blights.map((b) => ({ ...b })),
      faceRegion: (region: number) => (globe.rot = faceAngle(lab.built, region)),
    },
  })
  requestAnimationFrame(frame)
}
