import type { Camera } from '../render/camera'
import { nearImage } from '../render/period'
import type { Message } from '../ui/messages'
import { savedToast } from '../ui/toastKeep'
import type { HeldToast, ToastGate } from '../ui/toastPolicy'
import type { SimClient } from '../worker/client'

export const HELD_LIMIT = 5

export type GateCamera = Pick<Camera, 'x' | 'y' | 'viewW' | 'viewH' | 'worldToScreenX' | 'worldToScreenY'> & { readonly freeH?: number }

/* While the idle tour runs, a toast about a place off the screen waits (a first or a saved-body toast, a few) or is dropped; one with no place, or about what is in view, shows as usual. */
export class TourToastGate implements ToastGate {
  private on = false
  private held: HeldToast[] = []
  private readonly camera: GateCamera
  private readonly client: Pick<SimClient, 'latest'>

  constructor(camera: GateCamera, client: Pick<SimClient, 'latest'>) {
    this.camera = camera
    this.client = client
  }

  get active(): boolean {
    return this.on
  }

  set active(on: boolean) {
    this.on = on
  }

  holds(message: Message): boolean {
    const where = message.where
    if (!this.on || where === undefined || where.x === undefined || where.y === undefined) {
      return false
    }
    return !this.inView(where.x, where.y)
  }

  private inView(x: number, y: number): boolean {
    const { camera, client } = this
    const period = client.latest === null ? 0 : client.latest.period
    const sx = camera.worldToScreenX(nearImage(x, camera.x, period))
    const sy = camera.worldToScreenY(nearImage(y, camera.y, period))
    return sx >= 0 && sx < camera.viewW && sy >= 0 && sy < (camera.freeH ?? camera.viewH)
  }

  keep(held: HeldToast): void {
    this.held.push(held)
    if (this.held.length > HELD_LIMIT) {
      const firstOnly = this.held.findIndex((h) => !savedToast(h.message))
      this.held.splice(firstOnly < 0 ? 0 : firstOnly, 1)
    }
  }

  take(): HeldToast[] {
    const out = this.held
    this.held = []
    return out
  }
}
