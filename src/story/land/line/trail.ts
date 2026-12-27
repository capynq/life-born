import type { Hands } from '../../hands/hands'
import { WET } from '../ground/ground.constants'

/* What he leaves behind where the rope draws him over the ground: spray, prints and dust. */
export class Trail {
  private marks = 0

  constructor(private readonly hands: Hands) {}

  wets(n: number): void {
    const { pilot, tracks } = this.hands.bench
    tracks.ring(pilot.col, pilot.row)
    this.hands.loose.spray(pilot, 'water', Math.round(n))
  }

  dusts(fast: number): void {
    this.marks += fast / 60
    if (this.marks > 7) {
      this.marks = 0
      const { pilot, tracks, here } = this.hands.bench
      if (here.wet(pilot.col, pilot.row) > WET.land) {
        this.wets(5)
      } else {
        tracks.print(pilot.col, pilot.row)
        this.hands.loose.dust(pilot, 2)
      }
    }
  }
}
