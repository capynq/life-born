import { requireCanvas } from '../ui/dom'
import { MapRenderer, type Glow, type View } from './civMockDraw'
import { WINDOW, loadMock, type MockData } from './civMockData'
import { Fx } from './civMockFx'
import { CivState } from './civMockState'
import { Track, wrap, type GalaxyInfo, type Spot } from './civMockTrack'
import { RATES, Ui } from './civMockUi'

/* LB-9 C2m, a throwaway lab (removed in C4): plays a recorded universe's civilisation events on a pixel map so the owner can judge the rhythm before any sim code. The recording is bun's trajectory, so nothing here runs the sim. Open `/?lab=civmock&seed=1&rate=16&t=33&play=1` (seed 1 to 3, rate 1, 16 or 32, t in game-min 33 to 60). `window.__civmock` drives it for capture. */

const ART = 3
const YEARS_PER_GAME_S = 2.7778e6
const MAX_DT = 0.1
const GLOW_AT = 2700
const SPREAD_LIGHTS = 3

interface Session {
  data: MockData
  track: Track
  state: CivState
  fx: Fx
  x: Float64Array
  y: Float64Array
  alive: Uint8Array
  galaxies: number[]
  infos: Map<number, GalaxyInfo>
}

function buildSession(data: MockData): Session {
  const track = new Track(data)
  const n = track.lights.length
  const state = new CivState(data, track.indexOfSys, n)
  const x = new Float64Array(n)
  const y = new Float64Array(n)
  const alive = new Uint8Array(n)
  const fx = new Fx(state, x, y, alive)
  const perCiv = new Map<number, Map<number, number>>()
  for (const e of data.events) {
    const light = e.kind === 'owner' && e.civ >= 0 ? track.indexOfSys.get(Number(e.sys)) : undefined
    if (light === undefined) {
      continue
    }
    const key = track.resolve(track.keyAt(light, e.t), WINDOW.to)
    if (key >= 0) {
      const civs = perCiv.get(key) ?? new Map<number, number>()
      civs.set(e.civ, (civs.get(e.civ) ?? 0) + 1)
      perCiv.set(key, civs)
    }
  }
  const spread = (key: number): number => [...perCiv.get(key)!.values()].filter((n) => n >= SPREAD_LIGHTS).length
  const rows = (key: number): number => [...perCiv.get(key)!.values()].reduce((a, n) => a + n, 0)
  const galaxies = [...perCiv.keys()].sort((a, b) => spread(b) - spread(a) || rows(b) - rows(a))
  return { data, track, state, fx, x, y, alive, galaxies, infos: new Map() }
}

class Lab {
  private readonly ui: Ui
  private readonly renderer = new MapRenderer()
  private session: Session | null = null
  private cache = new Map<number, Session>()
  private seed = 1
  private t = WINDOW.from
  private rate = 1
  private playing = true
  private home = false
  private galaxy = 0
  private clock = 0
  private view: View = { cx: 0, cy: 0, scale: 0.2, size: 1e9 }
  private snapView = true
  private info: GalaxyInfo | null = null
  private last = 0
  private readonly spot: Spot = { x: 0, y: 0 }
  ready = false

  constructor(private readonly folder: string) {
    this.ui = new Ui({
      seed: (n) => void this.setSeed(n),
      play: (on) => this.play(on),
      rate: (x) => this.setRate(x),
      seek: (min) => this.seek(min),
      galaxy: () => this.selectGalaxy(this.galaxy + 1),
      home: (on) => this.setHome(on),
    })
    this.ui.mount(this.renderer.canvas, ART)
    window.addEventListener('resize', () => this.layout())
    window.addEventListener('keydown', (e) => this.key(e))
    this.layout()
  }

  private layout(): void {
    const { w, h } = this.ui.layout()
    this.renderer.resize(Math.floor(w / ART), Math.floor(h / ART))
    this.ui.mount(this.renderer.canvas, ART)
    this.snapView = true
    this.draw(0)
  }

  async setSeed(n: number): Promise<void> {
    this.ready = false
    this.seed = n
    this.ui.say(`LOADING SEED ${n} ...`)
    try {
      let session = this.cache.get(n)
      if (session === undefined) {
        session = buildSession(await loadMock(n, this.folder))
        this.cache.set(n, session)
      }
      this.session = session
      this.galaxy = 0
      this.ui.say('')
      this.mark()
      this.seek(this.t / 60)
      this.ready = true
    } catch (error) {
      this.ui.say(String(error instanceof Error ? error.message : error))
    }
  }

  play(on: boolean): void {
    this.playing = on
    this.mark()
  }

  setRate(x: number): void {
    this.rate = x
    this.mark()
  }

  setHome(on: boolean): void {
    this.home = on
    if (this.session !== null) {
      this.session.fx.showHome = on
    }
    this.mark()
  }

  private mark(): void {
    this.ui.mark(this.seed, this.rate, this.playing, this.home)
  }

  seek(min: number): void {
    const s = this.session
    this.t = Math.min(WINDOW.to, Math.max(WINDOW.from, min * 60))
    if (s === null) {
      return
    }
    this.place(s)
    s.state.advance(this.t, null)
    s.fx.showHome = this.home
    s.fx.reset()
    this.snapView = true
    this.draw(0)
  }

  selectGalaxy(index: number): void {
    const s = this.session
    if (s === null || s.galaxies.length === 0) {
      return
    }
    const slots = s.galaxies.length + 1
    this.galaxy = ((index % slots) + slots) % slots
    this.snapView = true
    this.draw(0)
  }

  private key(e: KeyboardEvent): void {
    const map: Record<string, () => void> = {
      ' ': () => this.play(!this.playing),
      g: () => this.selectGalaxy(this.galaxy + 1),
      h: () => this.setHome(!this.home),
      '1': () => this.setRate(RATES[0].x),
      '2': () => this.setRate(RATES[1].x),
      '3': () => this.setRate(RATES[2].x),
      ArrowRight: () => this.seek(this.t / 60 + 0.5),
      ArrowLeft: () => this.seek(this.t / 60 - 0.5),
    }
    const run = map[e.key.length === 1 ? e.key.toLowerCase() : e.key]
    if (run !== undefined && !(e.target instanceof HTMLInputElement && e.key === ' ')) {
      e.preventDefault()
      run()
    }
  }

  private place(s: Session): void {
    const box = s.track.box(this.t)
    s.fx.size = box.size
    for (let i = 0; i < s.x.length; i++) {
      const on = s.track.at(i, this.t, this.spot)
      s.alive[i] = on ? 1 : 0
      if (on) {
        s.x[i] = this.spot.x
        s.y[i] = this.spot.y
      }
    }
  }

  private infoOf(s: Session, key: number): GalaxyInfo {
    let info = s.infos.get(key)
    if (info === undefined) {
      info = s.track.galaxyInfo(key, GLOW_AT)
      s.infos.set(key, info)
    }
    return info
  }

  private glows(s: Session): Glow[] {
    const out: Glow[] = []
    for (const key of s.track.liveKeys(this.t)) {
      const info = this.infoOf(s, key)
      if (info.lights >= 3 && s.track.centre(key, this.t, this.spot)) {
        out.push({ x: this.spot.x, y: this.spot.y, radius: info.core * 2.4, strength: s.track.isBig(key, this.t) ? 0.55 : 0.32 })
      }
    }
    return out
  }

  private follow(s: Session, dt: number): GalaxyInfo | null {
    this.info = this.followKey(s, dt)
    return this.info
  }

  private followKey(s: Session, dt: number): GalaxyInfo | null {
    const key = s.galaxies[Math.min(this.galaxy, s.galaxies.length - 1)]
    if (key === undefined) {
      return null
    }
    const info = this.infoOf(s, key)
    const size = s.track.box(this.t).size
    const aim = this.galaxy >= s.galaxies.length ? this.mapAim(s, size) : this.galaxyAim(s, key, info)
    if (aim === null) {
      return info
    }
    const k = this.snapView ? 1 : 1 - Math.exp(-dt * 4)
    this.view = {
      cx: this.view.cx + wrap(aim.x - this.view.cx, size) * k,
      cy: this.view.cy + wrap(aim.y - this.view.cy, size) * k,
      scale: this.view.scale + (aim.scale - this.view.scale) * k,
      size,
    }
    this.snapView = false
    return info
  }

  private galaxyAim(s: Session, key: number, info: GalaxyInfo): { x: number; y: number; scale: number } | null {
    if (!s.track.centre(s.track.resolve(key, this.t), this.t, this.spot)) {
      return null
    }
    return { x: this.spot.x, y: this.spot.y, scale: (Math.min(this.renderer.width, this.renderer.height) * 0.46) / (info.radius * 1.15) }
  }

  private mapAim(s: Session, size: number): { x: number; y: number; scale: number } | null {
    const first: Spot = { x: 0, y: 0 }
    let lo = { x: 0, y: 0 }
    let hi = { x: 0, y: 0 }
    let n = 0
    for (const key of s.galaxies) {
      if (!s.track.centre(s.track.resolve(key, this.t), this.t, this.spot)) {
        continue
      }
      if (n === 0) {
        first.x = this.spot.x
        first.y = this.spot.y
      }
      const dx = wrap(this.spot.x - first.x, size)
      const dy = wrap(this.spot.y - first.y, size)
      lo = n === 0 ? { x: dx, y: dy } : { x: Math.min(lo.x, dx), y: Math.min(lo.y, dy) }
      hi = n === 0 ? { x: dx, y: dy } : { x: Math.max(hi.x, dx), y: Math.max(hi.y, dy) }
      n++
    }
    if (n === 0) {
      return null
    }
    const pad = 1300
    const half = Math.max((hi.x - lo.x) / 2 + pad, ((hi.y - lo.y) / 2 + pad) * (this.renderer.width / this.renderer.height))
    return { x: first.x + (lo.x + hi.x) / 2, y: first.y + (lo.y + hi.y) / 2, scale: this.renderer.width / 2 / half }
  }

  private draw(dt: number): void {
    const s = this.session
    if (s === null) {
      return
    }
    const info = this.snapView ? this.follow(s, dt) : this.info
    this.renderer.render({
      view: this.view,
      x: s.x,
      y: s.y,
      alive: s.alive,
      state: s.state,
      fx: s.fx,
      glows: this.glows(s),
      tintRadius: (info?.spacing ?? 14) * 2.1,
      clock: this.clock,
    })
    const alive = [...s.state.civs.values()].filter((c) => c.ended < 0 && c.lights > 0)
    this.ui.time(this.t, (this.t * YEARS_PER_GAME_S) / 1e9, alive.length)
    this.ui.showCaptions(s.fx.captions)
    this.ui.showCivs([...s.state.civs.values()])
    this.ui.galaxyLabel(this.galaxy >= s.galaxies.length ? 'ALL GALAXIES  [G]' : `GALAXY ${this.galaxy + 1}/${s.galaxies.length}  [G]`)
  }

  step(dt: number, render = true): void {
    const s = this.session
    if (s === null) {
      return
    }
    this.clock += dt
    if (this.playing) {
      this.t = Math.min(WINDOW.to, this.t + dt * this.rate)
      if (this.t >= WINDOW.to) {
        this.playing = false
      }
    }
    this.place(s)
    s.state.advance(this.t, s.fx)
    s.fx.update(dt)
    this.follow(s, dt)
    if (render) {
      this.draw(dt)
    }
  }

  loop = (now: number): void => {
    const dt = Math.min(MAX_DT, (now - this.last) / 1000)
    this.last = now
    if (this.ready && this.last > 0) {
      this.step(dt)
    }
    requestAnimationFrame(this.loop)
  }

  report(): Record<string, unknown> {
    const s = this.session
    return {
      seed: this.seed,
      t: this.t,
      rate: this.rate,
      playing: this.playing,
      galaxy: this.galaxy,
      galaxies: s?.galaxies ?? [],
      civs: s === null ? [] : [...s.state.civs.values()].map((c) => ({ civ: c.civ, hue: c.hue, lights: c.lights, ended: c.ended, pattern: c.pattern })),
      skipped: s?.state.skipped ?? 0,
      owned: s === null ? 0 : s.state.owner.reduce((a, o) => a + (o >= 0 ? 1 : 0), 0),
    }
  }
}

export function runCivMockLab(): void {
  requireCanvas('view').style.display = 'none'
  const query = new URLSearchParams(location.search)
  const lab = new Lab(`/${query.get('data') ?? 'civmock'}`)
  const rate = Number(query.get('rate') ?? 1)
  lab.setRate(RATES.some((r) => r.x === rate) ? rate : 1)
  lab.play(query.get('play') !== '0')
  lab.seek(Number(query.get('t') ?? 33))
  lab.setHome(query.get('home') === '1')
  void lab.setSeed(Number(query.get('seed') ?? 1)).then(() => requestAnimationFrame(lab.loop))
  Object.assign(window, {
    __civmock: {
      lab,
      seek: (min: number) => lab.seek(min),
      setRate: (x: number) => lab.setRate(x),
      play: (on: boolean) => lab.play(on),
      setSeed: (n: number) => lab.setSeed(n),
      selectGalaxy: (i: number) => lab.selectGalaxy(i),
      step: (dt: number, count = 1, render = true) => {
        for (let i = 0; i < count; i++) {
          lab.step(dt, render && i === count - 1)
        }
      },
      report: () => lab.report(),
      ready: () => lab.ready,
    },
  })
}
