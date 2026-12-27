import type { LandScene } from '../../land/landScene'

/* Whether he came to where people live, by whatever way: once for each ground he comes to. */
export class Visits {
  private met = false

  step({ phase, way, near, villages: { afar } }: LandScene): boolean {
    if (phase === 'none' || way.q < 1) {
      this.met = false
      return false
    }
    const was = this.met
    this.met ||= afar.sees(near)
    return this.met && !was
  }
}
