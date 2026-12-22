import { PlateMap } from './plateLattice'
import { DISC_HALF, DISC_LON_BITS, DISC_SUB_BITS, MAP_H, MAP_W, PLATE_PUMP_MS, PLATE_PUMP_ROWS, PLATE_ROLL, PLATE_TILT } from './plates.constants'

const TAU = 2 * Math.PI
const SIDE = 2 * DISC_HALF

/* The near face of a unit sphere as the viewer sees it under the structure's fixed lean: for each sample of the disc, the map row and longitude it looks at before the turn. One table serves every radius, so a zoom builds nothing; the far wall is the same table read from the other end, mirrored through the centre (ANTIPODE). */
class PlateDisc {
  readonly samples = new Uint32Array(SIDE * SIDE)
  private row = 0

  get ready(): boolean {
    return this.row >= SIDE
  }

  step(rows: number): void {
    for (let n = 0; n < rows && !this.ready; n++) {
      this.bakeRow(this.row++)
    }
  }

  private bakeRow(j: number): void {
    const ct = Math.cos(PLATE_TILT)
    const st = Math.sin(PLATE_TILT)
    const cr = Math.cos(PLATE_ROLL)
    const sr = Math.sin(PLATE_ROLL)
    const y = (j + 0.5) / DISC_HALF - 1
    const reach = Math.min(DISC_HALF, Math.ceil(Math.sqrt(Math.max(0, 1 - y * y)) * DISC_HALF) + 2)
    for (let i = DISC_HALF - reach; i < DISC_HALF + reach; i++) {
      const x = (i + 0.5) / DISC_HALF - 1
      const over = Math.max(1, Math.hypot(x, y))
      const px = x / over
      const py = y / over
      const z = Math.sqrt(Math.max(0, 1 - px * px - py * py))
      const rx = px * cr + py * sr
      const ry = py * cr - px * sr
      const Y = ry * ct - z * st
      const Z = ry * st + z * ct
      const lon = Math.floor((Math.atan2(Z, rx) / TAU + 1) * (MAP_W << DISC_SUB_BITS)) & ((MAP_W << DISC_SUB_BITS) - 1)
      const row = Math.min(MAP_H - 1, Math.floor((Math.asin(Math.max(-1, Math.min(1, Y))) / Math.PI + 0.5) * MAP_H))
      this.samples[j * SIDE + i] = (row << DISC_LON_BITS) | lon
    }
  }
}

/* The two tables every swarm is drawn from, built once a session: ahead of need in short slices (pump), or at once when something must draw now (finish). */
export class PlateTables {
  readonly map = new PlateMap()
  readonly disc = new PlateDisc()

  get ready(): boolean {
    return this.disc.ready
  }

  private step(): void {
    if (this.map.ready) {
      this.disc.step(PLATE_PUMP_ROWS)
    } else {
      this.map.step(PLATE_PUMP_ROWS)
    }
  }

  pump(now: () => number, budgetMs = PLATE_PUMP_MS): boolean {
    const until = now() + budgetMs
    while (!this.ready && now() < until) {
      this.step()
    }
    return this.ready
  }

  finish(): this {
    while (!this.ready) {
      this.step()
    }
    return this
  }
}

export const PLATE_TABLES = new PlateTables()
