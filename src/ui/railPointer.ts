import { PLATE_AIM_MS, PLATE_HOLD_MS } from './rail.constants'
import { aimsAtPlate, type RailBox } from './railPlace'

interface Point {
  x: number
  y: number
}

/* Which row the pointer means (LB-135): the row under it, held a moment after it leaves so that it can reach the plate, and kept while it crosses other rows on a line to the plate. */
export class RailPointer {
  private civ = -1
  /* The row the aim timer is about to take. */
  private aimed = -1
  private timer: ReturnType<typeof setTimeout> | null = null
  private from: Point | null = null
  private to: Point | null = null

  constructor(
    private readonly plate: () => RailBox | null,
    private readonly changed: () => void,
  ) {}

  get over(): number {
    return this.civ
  }

  move(x: number, y: number): void {
    if (this.to === null || Math.hypot(x - this.to.x, y - this.to.y) > 2) {
      this.from = this.to
      this.to = { x, y }
    }
  }

  enter(civ: number): void {
    this.stop()
    if (civ === this.civ) {
      return
    }
    const plate = this.civ < 0 ? null : this.plate()
    if (plate !== null && this.from !== null && this.to !== null && aimsAtPlate(this.from, this.to, plate)) {
      this.aimed = civ
      this.timer = setTimeout(() => this.set(civ), PLATE_AIM_MS)
      return
    }
    this.set(civ)
  }

  leave(): void {
    this.stop()
    this.timer = setTimeout(() => this.set(-1), PLATE_HOLD_MS)
  }

  /* A row taken off the rail gets no pointerleave, so it is let go of here. */
  forget(gone: number): void {
    if (this.civ === gone || this.aimed === gone) {
      this.stop()
      this.civ = -1
    }
  }

  private set(civ: number): void {
    this.stop()
    if (civ !== this.civ) {
      this.civ = civ
      this.changed()
    }
  }

  private stop(): void {
    this.aimed = -1
    if (this.timer !== null) {
      clearTimeout(this.timer)
      this.timer = null
    }
  }
}
