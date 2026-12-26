import { CloseBodyRig, OWES, type RigPrep } from '../../render/closeBodyRig'
import { CloseStar } from '../../render/closeStar'
import type { StarSurfaceLook } from '../../render/closeStarLook'
import { Framebuffer } from '../../render/framebuffer'
import { PALETTE_ABGR } from '../../render/palette'
import { LOOK } from '../../render/planetGeometry'
import { cloudClock } from '../../render/relief/cloudClock'
import { groundWidthFor } from '../../render/relief/bakeBudget'
import { cloudWidthFor } from '../../render/relief/cloudView'
import { bakeSlice, bakeStep } from '../../render/relief/groundBake'
import { reliefLookOf } from '../../render/relief/reliefLook'
import { driftClock } from '../../render/relief/deckDrift'
import { drawFlatWorld, drawLavaGlow, drawWorld, worldReachPx } from '../../render/smallWorld'
import { ringSpecFor } from '../../surface/rings'
import { clamp } from '../base/math'
import { bedsOf, placesOf } from '../grow/places'
import { canLand, isClouded } from '../land/ground/groundWorld'
import { BUFFER_STEP, FINE, HELD_MOST, LIGHT, NIGHT, PAD, SOLID, SUN_SOLID } from './globes.constants'
import { openSide } from './openSide'
import { SUN_ID, type Facing, type GlobeAsk, type GlobeOrder, type Picture } from './messages'

interface Held {
  prep: RigPrep
  rig: CloseBodyRig | null
  /* How far it is turned beside its own spin. */
  turn: number
  /* The surface, the weather and the facts its places were last told for: water freezes with the season. */
  told?: { surface: unknown; climate: unknown; prep: RigPrep }
}

const DOWN = { x: 0, y: -1 }

const brightest = (c: number): number => Math.max(c & 255, (c >> 8) & 255, (c >> 16) & 255)

/* Makes the globes of one system with the game's own painters, away from the page: the same surface, clouds and light Explore shows. */
export class GlobeDesk {
  private readonly worlds = new Map<number, Held>()
  private readonly fb = new Framebuffer(8, 8)
  /* The same world lit from the other side. */
  private readonly night = new Framebuffer(8, 8)
  private facing: Facing | null = null
  private order: number[] = []
  private star = new CloseStar()
  private sun: StarSurfaceLook | null = null
  private still = false
  private time = 0

  /* `anew`: another star's worlds, of which none is there yet. */
  system(sun: StarSurfaceLook, worlds: readonly GlobeOrder[], still: boolean, anew: boolean, facing: Facing | null): void {
    if (anew) {
      this.facing = facing
      this.worlds.clear()
    }
    this.sun = sun
    this.still = still
    for (const { id, prep } of worlds) {
      const held = this.worlds.get(id)
      if (held === undefined) {
        this.worlds.set(id, { prep, rig: null, turn: facing?.id === id ? facing.turn ?? 0 : 0 })
      } else {
        held.prep = prep
      }
    }
    this.order = worlds.map((w) => w.id)
  }

  /* The worlds from now on, the most wanted first; what falls out of the list too far loses its surface. */
  sort(ids: readonly number[]): void {
    this.order = ids.slice(0, HELD_MOST)
    for (const [id, held] of this.worlds) {
      if (held.rig !== null && !this.order.includes(id)) {
        held.rig = null
      }
    }
  }

  /* One slice of what the first unfinished world still owes; false when nothing is owed. */
  work(): boolean {
    if (this.sun !== null && this.star.step(this.sun) < 1) {
      return true
    }
    for (const [k, id] of this.order.entries()) {
      const held = this.worlds.get(id)
      if (held === undefined) {
        continue
      }
      held.rig ??= new CloseBodyRig()
      if (held.rig.owes !== OWES.nothing) {
        held.rig.prepare(held.prep, DOWN, this.time, false, true)
        return true
      }
      if (k < FINE.worlds && this.refine(held.rig)) {
        return true
      }
    }
    return false
  }

  /* One slice of the fine ground and clouds one sees close by; false when they are there. */
  private refine({ slot }: CloseBodyRig): boolean {
    if (slot.current === null) {
      return false
    }
    const { sides, sky } = reliefLookOf(slot.current, slot.climateMap ?? undefined)
    return sides.some(({ surface }) => bakeSlice(surface, groundWidthFor(FINE.r))) || (sky !== null && bakeStep(sky.bake, cloudWidthFor(FINE.r)))
  }

  globe(ask: GlobeAsk, nowS: number): Picture {
    const held = this.worlds.get(ask.id)
    const { fb } = this
    const light = { x: ask.lx, y: ask.ly }
    this.time = ask.time
    driftClock.step(ask.time, nowS, this.still)
    cloudClock.step(ask.time, nowS, this.still)
    const prep = held?.prep
    const ring = prep === undefined || prep.moon !== undefined ? null : ringSpecFor(prep.planet, prep.cls)
    const mid = Math.ceil(worldReachPx(ask.r, ring) * (1 + PAD.share)) + PAD.cells
    fb.resize(mid * 2, mid * 2)
    fb.clear(0)
    const rig = held?.rig ?? null
    if (rig !== null && prep !== undefined) {
      rig.prepare(prep, light, ask.time, false, false)
    }
    const shown = rig?.shown ?? 0
    if (shown < 1 && prep !== undefined) {
      const lava = prep.moon === undefined && prep.cls === 'lava'
      drawFlatWorld(fb, mid, mid, ask.r, LOOK[prep.moon === undefined ? prep.cls : 'barren'], prep.cls === 'gas-giant' && prep.moon === undefined, ring, light, 1)
      if (lava) {
        drawLavaGlow(fb, mid, mid, ask.r, 1)
      }
    }
    if (rig === null || held === undefined || shown <= 0) {
      return { id: ask.id, r: ask.r, size: mid * 2, made: false, turn: 0, buffer: this.sheet(mid, ask.r + 0.5, ask.buffer, 0) }
    }
    this.face(held, ask.id, rig)
    const draw = { viewLon: held.turn }
    this.night.resize(mid * 2, mid * 2)
    this.night.clear(0)
    drawWorld(this.night, mid, mid, ask.r, rig, { x: -ask.lx, y: -ask.ly }, ask.time, shown, draw)
    drawWorld(fb, mid, mid, ask.r, rig, light, ask.time, shown, draw)
    return { id: ask.id, r: ask.r, size: mid * 2, made: shown >= 1, turn: held.turn, ...(shown >= 1 ? this.places(held, rig) : {}), buffer: this.dusk(mid, ask.r + 0.5, this.sheet(mid, ask.r + 0.5, ask.buffer, 0)) }
  }

  private places(held: Held, { slot }: CloseBodyRig): Pick<Picture, 'places' | 'beds'> {
    const { prep, told } = held
    const { current: surface, climateMap: climate } = slot
    if (surface === null || climate === null || (told?.surface === surface && told.climate === climate && told.prep === prep)) {
      return {}
    }
    held.told = { surface, climate, prep }
    const world = { surface, climate }
    return canLand(prep) && !isClouded(prep) ? { places: placesOf(world, prep), beds: bedsOf(world) } : { places: [], beds: [] }
  }

  /* Once, before its surface is first seen. */
  private face(held: Held, id: number, rig: CloseBodyRig): void {
    const { facing } = this
    if (facing === null || facing.id !== id) {
      return
    }
    this.facing = null
    held.turn = facing.turn ?? openSide(rig.slot, { x: facing.lx, y: facing.ly }, facing.time)
  }

  sunAt(r: number, turn: number, time: number, buffer: ArrayBuffer | null): Picture {
    const { fb } = this
    /* A fast spinner is wider than it is tall. */
    const wide = 1 + (this.sun?.oblate ?? 0)
    const mid = Math.ceil(r * wide * (1 + PAD.sun)) + PAD.cells
    fb.resize(mid * 2, mid * 2)
    fb.clear(0)
    if (this.sun !== null) {
      this.star.draw(fb, mid, mid, r, this.sun, { phase: turn, time, glow: 0.6, share: 1 })
    }
    return { id: SUN_ID, r, size: mid * 2, made: this.sun !== null && this.star.step(this.sun) >= 1, turn: 0, buffer: this.sheet(mid, r * SUN_SOLID, buffer, LIGHT, wide) }
  }

  /* Lays the faint ground of the night side in. By day the other picture is the darker one and changes nothing. */
  private dusk(mid: number, rim: number, buffer: ArrayBuffer): ArrayBuffer {
    const { pixels, width } = this.night
    const out = new Uint32Array(buffer)
    let o = 0
    for (let j = 0; j < width; j++) {
      const dy = j + 0.5 - mid
      for (let i = 0; i < width; i++, o++) {
        const dx = i + 0.5 - mid
        if (dx * dx + dy * dy <= rim * rim) {
          const by = PALETTE_ABGR[pixels[o]]
          const is = out[o]
          const keep = 1 - NIGHT.under * clamp((brightest(by) / 2 - brightest(is)) / NIGHT.soft)
          const r = Math.max((is & 255) * keep, (by & 255) * NIGHT.r)
          const g = Math.max(((is >> 8) & 255) * keep, ((by >> 8) & 255) * NIGHT.g)
          const b = Math.max(((is >> 16) & 255) * keep, ((by >> 16) & 255) * NIGHT.b)
          out[o] = ((SOLID << 24) | (b << 16) | (g << 8) | r) >>> 0
        }
      }
    }
    return buffer
  }

  /* The cells in colours: solid inside `rim`, and outside it `past` for whatever was painted there, 0 meaning solid too. */
  private sheet(mid: number, rim: number, old: ArrayBuffer | null, past: number, wide = 1): ArrayBuffer {
    const { pixels, width } = this.fb
    const bytes = pixels.length * 4
    const buffer = old !== null && old.byteLength >= bytes ? old : new ArrayBuffer(Math.ceil(bytes / BUFFER_STEP) * BUFFER_STEP)
    const out = new Uint32Array(buffer)
    const outer = ((past === 0 ? SOLID : past) << 24) >>> 0
    let o = 0
    for (let j = 0; j < width; j++) {
      const dy = j + 0.5 - mid
      for (let i = 0; i < width; i++, o++) {
        const dx = (i + 0.5 - mid) / wide
        const inside = dx * dx + dy * dy <= rim * rim
        out[o] = inside ? PALETTE_ABGR[pixels[o]] : pixels[o] === 0 ? 0 : ((PALETTE_ABGR[pixels[o]] & 0xffffff) | outer) >>> 0
      }
    }
    return buffer
  }
}
