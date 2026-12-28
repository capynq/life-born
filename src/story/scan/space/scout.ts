import type { Screen } from '../../base/screen'
import type { Flight } from '../../flight/flight'
import type { Input } from '../../flight/input'
import { oldWorldOf } from '../../glint/oldWorld'
import type { Finds } from '../../hands/finds'
import type { Pose } from '../../paint/shipPaint'
import type { Look } from '../pick'
import { Ray, type Spot } from '../ray'
import { LINGERS, partOf, TELLS } from '../scan.constants'
import { NOSE, REACH } from './space.constants'
import { spaceSights, worldOf } from './spaceSights'
import type { World } from '../../system/storySystem'
import { KEYS } from '../../flight/keys.constants'

const KEY = KEYS.look[0]

/* The scanner in her nose while she flies: the light goes to the pointer, to the world the button is held on, or where she looks when she is steered by keys. */
export class Scout {
  readonly ray = new Ray({ x: (v) => v, y: (v) => v })
  /* Her light is on. */
  lit = false
  /* Seconds the light still stands after a tap. */
  private after = 0

  constructor(private readonly flight: Flight, private readonly input: Input, private readonly finds: Finds) {}

  /* `able`: she is there, and nothing else is to be done now. */
  step(dt: number, able: boolean, high: number): void {
    const { input, flight, finds } = this
    this.after = input.took(KEY) ? LINGERS : Math.max(0, this.after - dt)
    this.lit = able && (input.aim || flight.pilot.looks !== null || input.down(KEY) === 1 || this.after > 0)
    if (this.ray.step(dt, this.lit ? this.look(high) : null, (l) => spaceSights(flight, l, finds.known ? null : oldWorldOf(flight.system, finds)))) {
      this.tell()
    }
  }

  private get grown(): boolean {
    return this.flight.needs.grown.has('eye')
  }

  /* How far her light goes, as a share of the picture's height. */
  get share(): number {
    return this.grown ? REACH.share : REACH.weak
  }

  private look(high: number): Look {
    const { input, flight } = this
    const { lens, pilot: { looks } } = flight
    const { px: x, py: y } = lens
    const aim = looks !== null ? { x: lens.wx(looks), y: lens.wy(looks) } : input.aim || input.leads || (input.byMouse && input.seen) ? { x: input.mx, y: input.my } : null
    return { x, y, dir: aim === null ? flight.ship.heading : Math.atan2(aim.y - y, aim.x - x), aim, reach: high * this.share }
  }

  /* What was looked at long enough is known from now on, and its gauge answers. */
  private tell(): void {
    const { finds, flight } = this
    const { sight, age } = this.ray
    if (sight === null) {
      return
    }
    const { lit } = flight.needs
    if (sight.use !== undefined && age > TELLS.uses) {
      lit[sight.use] = Math.max(lit[sight.use], 0.4)
    }
    if (age > partOf(sight)) {
      const w = worldOf(flight.system, sight)
      if (sight.word !== '') {
        finds.lore.note('sky', sight.word)
      }
      if (w !== undefined) {
        finds.scan(w === null ? null : flight.system.facts.planets[w.planet].slot, w?.moon ?? -1)
      }
    }
  }

  /* The world her light has read, while it lies on it. */
  get reads(): World | null {
    const { sight, age } = this.ray
    return sight === null || age <= partOf(sight) ? null : (worldOf(this.flight.system, sight) ?? null)
  }

  /* Something else is told of that world first. */
  get holds(): boolean {
    return this.ray.sight?.rounds !== true
  }

  paint(p: Screen, pose: Pose): void {
    const hand: Spot = { x: pose.x + Math.cos(pose.heading) * pose.len * NOSE, y: pose.y + Math.sin(pose.heading) * pose.len * NOSE }
    this.ray.shine(p, hand)
    this.ray.short(p, hand)
    this.ray.show(p, hand)
  }
}
