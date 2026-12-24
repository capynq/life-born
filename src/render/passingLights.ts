import { drawBlastLight, passingLight, passingNear, passingShare, type PassingBlast } from './blastLight'
import { PASS_NEARS_S, PASS_NEW_S, PASS_REACH, PASS_S } from './blastLight.constants'
import type { Camera } from './camera'
import { detailTile } from './deathDetail'
import type { Framebuffer } from './framebuffer'
import { nearImage } from './period'
import { motionStill } from './starTime'

/* A blast as the store holds it: its place and grown half span in the world, the age of its fire, and what tells it from the others. */
export interface Fire {
  key: object
  x: number
  y: number
  size: number
  age: number
  seed: number
}

/* A place from the middle of the view, in world units, as it was when its light came. */
interface Offset {
  dx: number
  dy: number
}

interface Passing extends Offset {
  size: number
  age: number
  /* How much of its light the view gets, by the distance, 0 to 1. */
  near: number
}

/* The light of the blasts too near to be seen whole. Each begins with its fire and goes along unseen, at the fire's place and age, while the view holds the fire whole, so a view that zooms in finds it already as bright as it should be. From then on it plays in wall time where it stood: at fast clocks a followed star leaves the blast in a few frames, and its light would go out like a flash. While the player holds the sim the light stands too, in the world: a view that moves then leaves it behind. */
export class PassingLights {
  private readonly lights = new Map<object, Passing>()
  /* The gas that shines hangs on the first light's star until all of them are gone, so its threads never jump. None shines if the threads were not made yet when that light came: they would come in at once. */
  private gas: (Offset & { seed: number }) | null = null
  /* Where the view was when the pause began, and how far it has gone since. */
  private stoodX = Number.NaN
  private stoodY = Number.NaN
  private goneX = 0
  private goneY = 0

  get count(): number {
    return this.lights.size
  }

  clear(): void {
    this.lights.clear()
  }

  /* `seconds` of wall time, none while the player holds the sim. `fires` are the blasts that burn now. */
  step(seconds: number, fires: readonly Fire[], fb: Framebuffer, camera: Camera): void {
    this.moveOff(seconds, camera)
    if (fires.length === 0 && this.lights.size === 0) {
      return
    }
    for (const [key, light] of this.lights) {
      light.age += seconds
      const over = seconds > 0 && this.shareOf(light, fb, camera) <= 0 && !fires.some((fire) => fire.key === key)
      if (light.age >= PASS_S || over) {
        this.lights.delete(key)
      }
    }
    for (const { key, x, y, size, age, seed } of fires) {
      const dx = (camera.worldToScreenX(x) - fb.width / 2) / camera.zoom
      const dy = (camera.worldToScreenY(y) - fb.height / 2) / camera.zoom
      const near = passingNear(Math.hypot(dx, dy) / size)
      const light = this.lights.get(key)
      const at = { dx: dx + this.goneX, dy: dy + this.goneY }
      if (light !== undefined && this.shareOf(light, fb, camera) <= 0) {
        Object.assign(light, at, { near })
      } else if (light !== undefined) {
        light.near += Math.max(0, near - light.near) * Math.min(1, seconds / PASS_NEARS_S)
      } else if (near > 0) {
        if (this.lights.size === 0) {
          this.gas = detailTile() === null ? null : { ...at, seed }
        }
        this.lights.set(key, { ...at, size, age, near: age < PASS_NEW_S ? near : 0 })
      }
    }
  }

  /* Without `threads` no gas shines, only the soft light is there. */
  draw(fb: Framebuffer, camera: Camera, threads = true): void {
    if (this.lights.size === 0) {
      return
    }
    const blasts: PassingBlast[] = []
    for (const light of this.lights.values()) {
      const strength = passingLight(light.age) * this.nearOf(light) * this.shareOf(light, fb, camera)
      if (strength > 0) {
        blasts.push({ ...this.onScreen(light, fb, camera), age: light.age, strength })
      }
    }
    drawBlastLight(fb, blasts, threads && this.gas !== null ? { ...this.onScreen(this.gas, fb, camera), seed: this.gas.seed } : null, motionStill())
  }

  /* A view that moved in a pause keeps what that left of the light when the sim goes on. */
  private moveOff(seconds: number, camera: Camera): void {
    if (seconds <= 0 && !Number.isNaN(this.stoodX)) {
      this.goneX = nearImage(camera.x, this.stoodX, camera.period) - this.stoodX
      this.goneY = nearImage(camera.y, this.stoodY, camera.period) - this.stoodY
      return
    }
    if (this.goneX !== 0 || this.goneY !== 0) {
      for (const [key, light] of this.lights) {
        light.near = this.nearOf(light)
        this.shift(light)
        if (light.near <= 0) {
          this.lights.delete(key)
        }
      }
      if (this.gas !== null) {
        this.shift(this.gas)
      }
    }
    this.goneX = 0
    this.goneY = 0
    this.stoodX = camera.x
    this.stoodY = camera.y
  }

  private shareOf({ size }: Passing, fb: Framebuffer, camera: Camera): number {
    return passingShare(size * camera.zoom, Math.hypot(fb.width, fb.height) / 2)
  }

  private shift(at: Offset): void {
    at.dx -= this.goneX
    at.dy -= this.goneY
  }

  /* The further from its star the view has gone, the less of the light it had: a view that stood where the light already falls loses it from there on. */
  private nearOf({ dx, dy, size, near }: Passing): number {
    if (this.goneX === 0 && this.goneY === 0) {
      return near
    }
    const stood = Math.hypot(dx, dy) / size
    const now = Math.hypot(dx - this.goneX, dy - this.goneY) / size
    return near * passingNear(now - Math.max(0, stood - PASS_REACH[0]))
  }

  private onScreen({ dx, dy }: Offset, fb: Framebuffer, camera: Camera): { sx: number; sy: number } {
    return { sx: Math.round(fb.width / 2 + (dx - this.goneX) * camera.zoom), sy: Math.round(fb.height / 2 + (dy - this.goneY) * camera.zoom) }
  }
}
