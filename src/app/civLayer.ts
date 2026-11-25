import type { SimEvent } from '../engine/events'
import { STAGE } from '../systems/civ/config'
import { PATTERN } from '../systems/civ/patterns'
import type { Camera } from '../render/camera'
import { lineInk, shadeInk, tintInk } from '../render/civInk'
import { HueBook } from '../render/civHues'
import { C } from '../render/palette'
import { emptyStamps, growStamps, type CivScene } from '../render/territory'
import type { BodyView } from '../render/view'
import type { FrameData } from '../worker/protocol'
import { CivBook, type CivInfo } from './civBook'
import { BASE_LEVEL, CivFx, LIFE, type Flight, type Pulse } from './civFx'

/* The civ layer on the map (LB-9 C4, design 1.2 and 5): reads the sim's civ tables and events, and builds each tick's screen-space scene for the territory renderer. What shows by zoom: at map zoom (`far` near 1) tint patches on galaxies and a small home ring per civ; at galaxy zoom a tint per settled light, seams where hues meet, two shades in a civil war, embers, probe diamonds, ship dots and the selected civ's trade lines; at system zoom (`system` near 1) the tint, seams and marks fade and the ships leaving stay. A civ's hue is unique among the civs in view (HueBook). */

export interface CivSceneInput {
  view: BodyView
  camera: Camera
  at: number
  far: number
  system: number
  selected: number
}

export interface CivTally {
  live: number
  starfaring: number
  lights: number
  ended: number
}

const UNITS = 8
const MIN_RADIUS = 4
const GALAXY_MIN_RADIUS = 5.5
const MAX_RADIUS = 10
const TRADE_REACH_PX = 60
/* A civ counts as in view when anything of it is drawn: every mark reaches at most this far past the screen edge. */
const IN_VIEW_PAD = MAX_RADIUS + 1
/* Design 5: tint cover is at most COVER x share at the base pattern level, so a fresh light is a faint haze and only a long-held one reads; a boom or golden age lifts it, never past COVER_CEIL. */
const COVER = 0.2
const COVER_CEIL = 0.3
const EMBER_COVER = 0.25
/* Probe marks: one per light (its newest maker), at the line ink but faint, and only at galaxy zoom. */
const MARK_ALPHA = 0.3
const MARKS_UNTIL_FAR_PROBE = 0.25
const WAR_SWAP_S = 1.6
const MARKS_UNTIL_FAR = 0.6
const RELEASE_EVERY_S = 1
const SAMPLE_LIMIT = 600

export class CivLayer {
  readonly book = new CivBook()
  readonly fx = new CivFx()
  readonly hues = new HueBook()
  readonly buildMs: number[] = []
  readonly drawMs: number[] = []
  readonly readMs: number[] = []
  seen = false
  private stamps = emptyStamps()
  private readonly scratch: CivScene = { stamps: this.stamps, radius: MIN_RADIUS, borders: false, rings: [], diamonds: [], dots: [], lines: [] }
  private readonly inView = new Set<number>()
  private releaseAt = 0
  private rowX = new Float32Array(0)
  private rowY = new Float32Array(0)

  noteEvent(event: SimEvent, at: number): void {
    switch (event.type) {
      case 'civFounded':
        this.fx.pulse(event.sysId, event.civ, event.parent >= 0 ? 'split' : 'found', at)
        return
      case 'civPattern':
        if (event.phase === 'end') {
          this.fx.phase.delete(event.civ)
        } else {
          this.fx.phase.set(event.civ, event.phase === 'phase' ? 1 : 0)
        }
        return
      case 'civContact':
        this.fx.pulse(-1, event.civ, 'meet', at)
        this.fx.pulse(-1, event.other, 'meet', at)
        return
      case 'civEnded': {
        const info = this.book.civs.get(event.civ)
        const home = info === undefined ? -1 : this.book.homeSysOf(info)
        if (home >= 0) {
          this.fx.embers.push({ sys: home, civ: event.civ, born: at })
        }
        return
      }
      default:
        return
    }
  }

  observe(frame: FrameData, at: number): void {
    const begin = performance.now()
    if (this.book.read(frame)) {
      this.fx.noteRead(this.book, at)
      push(this.readMs, performance.now() - begin)
    }
  }

  tally(): CivTally {
    const b = this.book
    let starfaring = 0
    for (const info of b.civs.values()) {
      if (info.stage === STAGE.starfaring) {
        starfaring++
      }
    }
    let lights = 0
    for (let r = 0; r < b.count; r++) {
      if (!b.isMark(r)) {
        lights++
      }
    }
    return { live: b.civs.size, starfaring, lights, ended: b.ended.size }
  }

  inViewCivs(): number[] {
    return [...this.inView].sort((p, q) => p - q)
  }

  noteDrawn(ms: number): void {
    push(this.drawMs, ms)
  }

  /* The scene for this tick, or null when there is nothing to draw (no civ yet): the layer then writes no pixel. */
  scene(input: CivSceneInput): CivScene | null {
    const b = this.book
    const fx = this.fx
    this.seen = false
    if (b.civs.size === 0 && b.count === 0 && fx.embers.length === 0 && fx.fades.length === 0 && fx.pulses.length === 0) {
      return null
    }
    const begin = performance.now()
    fx.step(b, input.at)
    this.placeRows(input)
    this.assignHues(input)
    const out = this.scratch
    out.rings.length = 0
    out.diamonds.length = 0
    out.dots.length = 0
    out.lines.length = 0
    out.radius = Math.min(MAX_RADIUS, Math.max(MIN_RADIUS + (GALAXY_MIN_RADIUS - MIN_RADIUS) * (1 - input.far), UNITS * input.camera.zoom))
    out.borders = input.far < 0.5 && input.system < 0.5
    this.fillStamps(input, out)
    this.addHomes(input, out)
    if (input.far < MARKS_UNTIL_FAR) {
      this.addMarks(input, out)
      this.addShips(input, out)
      this.addTrade(input, out)
    }
    this.addPulses(input, out)
    this.release(input.at)
    push(this.buildMs, performance.now() - begin)
    return out
  }

  private screen(input: CivSceneInput, sys: number, pad: number): { x: number; y: number } | null {
    const i = this.book.indexOfSys.get(sys)
    if (i === undefined) {
      return null
    }
    const { camera, view } = input
    const x = camera.worldToScreenX(view.x[i])
    const y = camera.worldToScreenY(view.y[i])
    if (x < -pad || y < -pad || x > camera.viewW + pad || y > camera.viewH + pad) {
      return null
    }
    return { x, y }
  }

  /* Each light row's screen place, once per scene; NaN for a system this frame does not hold. */
  private placeRows(input: CivSceneInput): void {
    const b = this.book
    if (this.rowX.length < b.count) {
      this.rowX = new Float32Array(Math.max(b.count, this.rowX.length * 2))
      this.rowY = new Float32Array(this.rowX.length)
    }
    const { camera, view } = input
    for (let r = 0; r < b.count; r++) {
      const i = b.indexOfRow(r)
      this.rowX[r] = i < 0 ? Number.NaN : camera.worldToScreenX(view.x[i])
      this.rowY[r] = i < 0 ? Number.NaN : camera.worldToScreenY(view.y[i])
    }
  }

  private onScreen(input: CivSceneInput, r: number, pad: number): boolean {
    const x = this.rowX[r]
    const y = this.rowY[r]
    return x >= -pad && y >= -pad && x <= input.camera.viewW + pad && y <= input.camera.viewH + pad
  }

  private homeOf(info: CivInfo): number {
    const home = this.book.homeSysOf(info)
    return home >= 0 ? home : info.capitalSys
  }

  private assignHues(input: CivSceneInput): void {
    const b = this.book
    const seen = this.inView
    seen.clear()
    for (let r = 0; r < b.count; r++) {
      if (!seen.has(b.civ[r]) && this.onScreen(input, r, IN_VIEW_PAD)) {
        seen.add(b.civ[r])
      }
    }
    for (const info of b.civs.values()) {
      if (!seen.has(info.id) && this.screen(input, this.homeOf(info), IN_VIEW_PAD) !== null) {
        seen.add(info.id)
      }
    }
    for (const e of this.fx.embers) {
      if (!seen.has(e.civ) && this.screen(input, e.sys, IN_VIEW_PAD) !== null) {
        seen.add(e.civ)
      }
    }
    const civs = [...seen].sort((p, q) => p - q)
    this.hues.assign(civs, (civ) => b.civs.get(civ)?.parent ?? -1)
  }

  private fillStamps(input: CivSceneInput, out: CivScene): void {
    const b = this.book
    const fx = this.fx
    const pad = out.radius + 1
    const fade = 1 - input.system
    this.stamps = growStamps(this.stamps, b.count + fx.embers.length)
    const s = this.stamps
    out.stamps = s
    const swap = Math.floor(input.at / WAR_SWAP_S) & 1
    let n = 0
    for (let r = 0; r < b.count; r++) {
      if (b.isMark(r)) {
        continue
      }
      const civ = b.civ[r]
      const info = b.civs.get(civ)
      const hue = this.hues.hueOf(civ)
      if (info === undefined || hue < 0 || !this.onScreen(input, r, pad)) {
        continue
      }
      const war = info.pattern === PATTERN.civilWar && ((b.flags[r] & 2) !== 0) !== (swap === 1)
      const dark = info.pattern === PATTERN.darkAge && (fx.phase.get(civ) ?? 0) === 0
      s.x[n] = this.rowX[r]
      s.y[n] = this.rowY[r]
      s.civ[n] = civ
      s.ink[n] = war ? shadeInk(hue) : tintInk(hue)
      s.alt[n] = dark ? C.rust : 0
      s.edge[n] = shadeInk(hue)
      s.level[n] = Math.min(COVER_CEIL, (COVER * b.share[r] * fx.levelOf(civ)) / BASE_LEVEL) * fx.fadeInOf(b.sys[r], civ, input.at) * fade
      if (s.level[n] > 0.01) {
        this.seen = true
      }
      n++
    }
    for (const e of fx.embers) {
      const p = this.screen(input, e.sys, pad)
      const hue = this.hues.hueOf(e.civ)
      if (p === null) {
        continue
      }
      const u = (input.at - e.born) / LIFE.ember
      const wobble = 0.75 + 0.25 * Math.sin(input.at * 7 + e.sys)
      s.x[n] = p.x
      s.y[n] = p.y
      s.civ[n] = -2
      s.ink[n] = C.rust
      s.alt[n] = hue >= 0 ? tintInk(hue) : C.crust
      s.edge[n] = C.rust
      s.level[n] = EMBER_COVER * (1 - u) * (1 - u) * wobble * fade
      n++
    }
    s.n = n
  }

  private addHomes(input: CivSceneInput, out: CivScene): void {
    const r = input.far > 0.5 ? 3 : 4
    const alpha = 0.85 * (1 - 0.8 * input.system)
    for (const info of this.book.civs.values()) {
      const hue = this.hues.hueOf(info.id)
      const p = hue < 0 ? null : this.screen(input, this.homeOf(info), r + 1)
      if (p !== null) {
        out.rings.push(p.x, p.y, r, lineInk(hue), alpha)
        this.seen = true
      }
    }
  }

  private addMarks(input: CivSceneInput, out: CivScene): void {
    const b = this.book
    const alpha = MARK_ALPHA * (1 - input.system)
    if (alpha <= 0 || input.far >= MARKS_UNTIL_FAR_PROBE) {
      return
    }
    const newest = new Map<number, number>()
    for (let r = 0; r < b.count; r++) {
      if (b.isMark(r) && this.hues.hueOf(b.civ[r]) >= 0) {
        const held = newest.get(b.sys[r])
        if (held === undefined || b.since[r] > b.since[held]) {
          newest.set(b.sys[r], r)
        }
      }
    }
    for (const r of newest.values()) {
      if (this.onScreen(input, r, 4)) {
        out.diamonds.push(this.rowX[r], this.rowY[r], 3, lineInk(this.hues.hueOf(b.civ[r])), alpha, 0, 1)
      }
    }
    for (const f of this.fx.fades) {
      const hue = this.hues.hueOf(f.civ)
      const p = hue < 0 || newest.has(f.sys) ? null : this.screen(input, f.sys, 4)
      if (p !== null) {
        out.diamonds.push(p.x, p.y, 3, lineInk(hue), alpha * (1 - (input.at - f.born) / LIFE.markFade), 0, 1)
      }
    }
  }

  private addShips(input: CivSceneInput, out: CivScene): void {
    for (const f of this.fx.flights.values()) {
      const hue = this.book.civs.has(f.civ) && this.inView.has(f.civ) ? this.hues.hueOf(f.civ) : -1
      const a = hue < 0 ? null : this.screen(input, f.from, 2000)
      const z = hue < 0 ? null : this.screen(input, f.to, 2000)
      if (a === null || z === null) {
        continue
      }
      this.addShip(out, f, a, z, hue, this.fx.progress(f, this.book.worldYear, input.at), input.camera)
    }
  }

  private addShip(out: CivScene, f: Flight, a: { x: number; y: number }, z: { x: number; y: number }, hue: number, u: number, camera: Camera): void {
    const x = a.x + (z.x - a.x) * u
    const y = a.y + (z.y - a.y) * u
    if (x < 0 || y < 0 || x > camera.viewW || y > camera.viewH) {
      return
    }
    if (f.probe) {
      out.dots.push(x, y, shadeInk(hue), 0.6)
      return
    }
    const back = Math.max(0, u - 0.08)
    out.dots.push(a.x + (z.x - a.x) * back, a.y + (z.y - a.y) * back, tintInk(hue), 0.6, x, y, lineInk(hue), 0.9)
  }

  /* The selected light's civ: dotted lines along its trade links, brighter in a trade boom. */
  private addTrade(input: CivSceneInput, out: CivScene): void {
    const b = this.book
    if (input.selected < 0 || input.system > 0.5) {
      return
    }
    let civ = -1
    for (let r = 0; r < b.count && civ < 0; r++) {
      if (!b.isMark(r) && b.indexOfRow(r) === input.selected) {
        civ = b.civ[r]
      }
    }
    const hue = civ < 0 ? -1 : this.hues.hueOf(civ)
    if (hue < 0) {
      return
    }
    const boom = b.civs.get(civ)?.pattern === PATTERN.tradeBoom
    for (let r = 0; r < b.count; r++) {
      if (b.civ[r] !== civ || b.isMark(r)) {
        continue
      }
      if (!this.onScreen(input, r, TRADE_REACH_PX)) {
        continue
      }
      for (let k = 0; k < 4; k++) {
        const j = b.linkOf(r, k)
        const q = j > b.sys[r] ? this.screen(input, j, TRADE_REACH_PX) : null
        if (q !== null && Math.abs(q.x - this.rowX[r]) + Math.abs(q.y - this.rowY[r]) <= 2 * TRADE_REACH_PX) {
          out.lines.push(this.rowX[r], this.rowY[r], q.x, q.y, boom ? shadeInk(hue) : tintInk(hue), boom ? 0.75 : 0.45)
        }
      }
    }
  }

  private pulseSys(p: Pulse): number {
    if (p.sys >= 0) {
      return p.sys
    }
    const info = this.book.civs.get(p.civ)
    return info === undefined ? -1 : this.homeOf(info)
  }

  private addPulses(input: CivSceneInput, out: CivScene): void {
    const k = input.far > 0.5 ? 0.6 : 1
    for (const p of this.fx.pulses) {
      const hue = this.inView.has(p.civ) ? this.hues.hueOf(p.civ) : -1
      const at = hue < 0 ? null : this.screen(input, this.pulseSys(p), IN_VIEW_PAD)
      if (at === null || (k < 1 && (p.kind === 'settle' || p.kind === 'lose'))) {
        continue
      }
      const big = p.kind === 'found' || p.kind === 'split' || p.kind === 'meet'
      const u = (input.at - p.born) / (big ? LIFE.found : LIFE.pulse)
      const fade = 1 - u
      if (p.kind === 'settle') {
        out.rings.push(at.x, at.y, 1.5 + 6 * u, lineInk(hue), fade * 0.9)
      } else if (p.kind === 'lose') {
        out.rings.push(at.x, at.y, 6 - 4.5 * u, C.slate, fade * 0.7)
      } else if (p.kind === 'found') {
        out.rings.push(at.x, at.y, k * (3 + 16 * u), lineInk(hue), fade * 0.9, at.x, at.y, k * (3 + 10 * u), shadeInk(hue), fade * 0.9)
      } else if (p.kind === 'split') {
        out.rings.push(at.x, at.y, k * (3 + 12 * u), C.mist, fade * 0.8, at.x, at.y, k * (2 + 7 * u), lineInk(hue), fade)
      } else {
        out.rings.push(at.x, at.y, k * (4 + 10 * u), C.mist, fade * 0.8)
      }
    }
  }

  /* A civ gives its hue back once it has ended and nothing of it still shows. */
  private release(at: number): void {
    if (at < this.releaseAt) {
      return
    }
    this.releaseAt = at + RELEASE_EVERY_S
    for (const civ of this.hues.holders()) {
      if (!this.book.civs.has(civ) && !this.fx.holds(civ)) {
        this.hues.release(civ)
      }
    }
  }
}

function push(list: number[], ms: number): void {
  list.push(ms)
  if (list.length > SAMPLE_LIMIT) {
    list.shift()
  }
}

