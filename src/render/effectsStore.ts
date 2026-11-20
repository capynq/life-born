import type { Camera } from './camera'
import { type CloudLayer } from './cloudLayer'
import type { Framebuffer } from './framebuffer'
import { drawNebulaCloud, drawNursery, drawNebula } from './effectsNebula'
import { drawRemnant, drawPlanetary, drawShockwave, drawFlash, drawBurst, drawShell, drawHaze, drawJet, drawNova, drawTypeIa, drawDisruption } from './effectsPaint'
import { EFFECT_CAP, EFFECT_TYPE_CAP, LIMITED_KINDS, progressOf } from './effectsSpawn'
import type { Effect } from './effectsSpawn'

export const MEMORY_RAMP_S = 1.5

export const MEMORY_TAU_S = 1.2

export const MEMORY_CAP = 24

const HAZE_STALL_S = 0.25

const MEMORY_KINDS: ReadonlySet<Effect['kind']> = new Set<Effect['kind']>(['nursery', 'remnant', 'planetary'])

export class Effects {
  readonly list: Effect[] = []
  readonly memories: Effect[] = []
  private frozen = 0
  private lastTime = Number.NaN
  private simSeen: number | undefined = undefined
  private simMoved = Number.NaN
  private readonly frozenAtBirth = new WeakMap<Effect, number>()

  add(e: Effect): void {
    this.frozenAtBirth.set(e, this.frozen)
    if (MEMORY_KINDS.has(e.kind)) {
      while (this.memories.length >= MEMORY_CAP) {
        this.memories.shift()
      }
      this.memories.push(e)
      return
    }
    if (e.kind === 'jet') {
      this.removeWhere((other) => other.kind === 'jet' && other.holeId === e.holeId)
    }
    if (LIMITED_KINDS.has(e.kind)) {
      this.trimKind(e.kind, EFFECT_TYPE_CAP - 1)
    }
    while (this.list.length >= EFFECT_CAP) {
      this.list.shift()
    }
    this.list.push(e)
  }

  private trimKind(kind: Effect['kind'], keep: number): void {
    let count = 0
    for (const other of this.list) {
      if (other.kind === kind) {
        count++
      }
    }
    for (let i = 0; i < this.list.length && count > keep; ) {
      if (this.list[i].kind === kind) {
        this.list.splice(i, 1)
        count--
      } else {
        i++
      }
    }
  }

  private removeWhere(predicate: (e: Effect) => boolean): void {
    for (let i = this.list.length - 1; i >= 0; i--) {
      if (predicate(this.list[i])) {
        this.list.splice(i, 1)
      }
    }
  }

  update(time: number, sim?: number): void {
    this.advanceFrozen(time, sim)
    for (let i = this.list.length - 1; i >= 0; i--) {
      const e = this.list[i]
      const done = e.kind === 'nebula' ? this.ageOf(e, time) >= e.duration : time - e.born >= e.duration
      if (done) {
        this.list.splice(i, 1)
      }
    }
    for (let i = this.memories.length - 1; i >= 0; i--) {
      const e = this.memories[i]
      if (this.ageOf(e, time) >= e.duration) {
        this.memories.splice(i, 1)
      }
    }
  }

  private advanceFrozen(time: number, sim: number | undefined): void {
    if (sim === undefined || sim !== this.simSeen) {
      this.simSeen = sim
      this.simMoved = time
    }
    const from = Math.max(this.lastTime, this.simMoved + HAZE_STALL_S)
    if (time > from) {
      this.frozen += time - from
    }
    this.lastTime = time
  }

  private ageOf(e: Effect, time: number): number {
    return time - e.born - (this.frozen - (this.frozenAtBirth.get(e) ?? this.frozen))
  }

  draw(fb: Framebuffer, cam: Camera, time: number, nebulaKeep = 1, clouds: CloudLayer | null = null): void {
    for (const e of this.list) {
      const p = progressOf(e, time)
      const sx = Math.round(cam.worldToScreenX(e.x))
      const sy = Math.round(cam.worldToScreenY(e.y))
      switch (e.kind) {
        case 'shockwave':
          drawShockwave(fb, cam, e, p, sx, sy)
          break
        case 'flash':
          drawFlash(fb, cam, e, p, sx, sy)
          break
        case 'nebula':
          if (clouds !== null) {
            drawNebulaCloud(fb, clouds, cam, e, memoryEnvelope(this.ageOf(e, time), e.duration), sx, sy, nebulaKeep)
          } else {
            drawNebula(fb, cam, e, p, sx, sy, nebulaKeep)
          }
          break
        case 'burst':
          drawBurst(fb, e, time, sx, sy)
          break
        case 'shell':
          if (clouds === null) {
            drawShell(fb, e, p, sx, sy, cam.zoom)
          }
          break
        case 'haze':
          if (clouds === null) {
            drawHaze(fb, e, p, sx, sy, cam.zoom)
          }
          break
        case 'jet':
          drawJet(fb, e, p, sx, sy)
          break
        case 'nova':
          drawNova(fb, e, p, sx, sy, cam.zoom)
          break
        case 'typeIa':
          drawTypeIa(fb, p, sx, sy)
          break
        case 'disruption':
          drawDisruption(fb, e, time, sx, sy)
          break
      }
    }
    if (clouds === null) {
      return
    }
    for (const e of this.memories) {
      const age = this.ageOf(e, time)
      const env = memoryEnvelope(age, e.duration)
      if (env <= 0) {
        continue
      }
      const sx = Math.round(cam.worldToScreenX(e.x))
      const sy = Math.round(cam.worldToScreenY(e.y))
      switch (e.kind) {
        case 'nursery':
          drawNursery(clouds, env, sx, sy)
          break
        case 'remnant':
          drawRemnant(fb, clouds, env, age, e.duration, sx, sy, cam.zoom, e.seed ?? 0)
          break
        case 'planetary':
          drawPlanetary(fb, clouds, env, age, e.duration, sx, sy, cam.zoom, e.seed ?? 0)
          break
      }
    }
  }
}

export function memoryEnvelope(age: number, duration: number): number {
  if (age < 0 || age >= duration) {
    return 0
  }
  const rise = Math.min(1, age / MEMORY_RAMP_S)
  const smooth = rise * rise * (3 - 2 * rise)
  return smooth * Math.exp(-Math.max(0, age - MEMORY_RAMP_S) / MEMORY_TAU_S)
}
