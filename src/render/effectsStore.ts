import type { Camera } from './camera'
import type { CloudLayer } from './cloudLayer'
import type { Framebuffer } from './framebuffer'
import { drawNebulaCloud, drawNursery, drawNebula } from './effectsNebula'
import { memoryEnvelope } from './deathHaze'
import { BARE_SCENE, DeathStore, type DeathScene } from './deathStore'
import { drawShockwave, drawFlash, drawNova, drawDisruption } from './effectsPaint'
import { EFFECT_CAP, EFFECT_TYPE_CAP, LIMITED_KINDS, progressOf } from './effectsSpawn'
import type { Effect } from './effectsSpawn'

export const MEMORY_CAP = 24

const HAZE_STALL_S = 0.25

export class Effects {
  readonly list: Effect[] = []
  readonly memories: Effect[] = []
  readonly deaths: DeathStore
  private frozen = 0
  private lastTime = Number.NaN
  private simSeen: number | undefined = undefined
  private simMoved = Number.NaN
  private readonly frozenAtBirth = new WeakMap<Effect, number>()

  constructor(deaths = new DeathStore()) {
    this.deaths = deaths
  }

  add(e: Effect): void {
    this.frozenAtBirth.set(e, this.frozen)
    if (e.kind === 'death') {
      this.deaths.add(e)
      return
    }
    if (e.kind === 'nursery') {
      while (this.memories.length >= MEMORY_CAP) {
        this.memories.shift()
      }
      this.memories.push(e)
      return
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

  update(time: number, sim?: number, paused = false): void {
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
    this.deaths.update(time, (e) => this.ageOf(e, time), sim, paused)
  }

  /* What the dead left, under every body: the star in the middle and the neighbours stand in front of it. */
  drawUnder(fb: Framebuffer, cam: Camera, time: number, scene: DeathScene = BARE_SCENE): void {
    this.deaths.drawClouds(fb, cam, time, scene)
    this.deaths.paintings.pump()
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
        case 'nova':
          drawNova(fb, e, p, sx, sy, cam.zoom)
          break
        case 'disruption':
          drawDisruption(fb, p, sx, sy)
          break
      }
    }
    this.deaths.drawFlashes(fb, cam)
    if (clouds === null) {
      return
    }
    for (const e of this.memories) {
      const env = memoryEnvelope(this.ageOf(e, time), e.duration)
      if (env > 0) {
        drawNursery(clouds, env, Math.round(cam.worldToScreenX(e.x)), Math.round(cam.worldToScreenY(e.y)))
      }
    }
  }
}
