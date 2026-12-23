import { CHANGE_S } from './living.constants'
import { reachOf, type SeaStorm } from './seaStorms'

/* The storms as shown. A storm grows far more slowly than this lets it, so they are what the world has now, but where the world itself has just changed, or where two that overlap swap which is the stronger: then a storm its seas no longer feed dies away where it was, and one they feed now comes up, over CHANGE_S. */
export class StormEase {
  private readonly shown = new Map<number, SeaStorm>()
  private readonly list: SeaStorm[] = []
  private last = Number.NaN
  private jump = true

  /* The next storms are shown as they are, at once. */
  snap(): void {
    this.jump = true
  }

  at(seconds: number, storms: readonly SeaStorm[]): readonly SeaStorm[] {
    const passed = seconds - this.last
    const jump = this.jump || !(passed >= 0 && passed <= CHANGE_S)
    const most = passed / CHANGE_S
    this.last = seconds
    this.jump = false
    this.list.length = 0
    for (const [key, was] of this.shown) {
      if (storms.every((o) => o.key !== key)) {
        const power = jump ? 0 : was.power - most
        if (power <= 0) {
          this.shown.delete(key)
        } else {
          this.keep({ ...was, power, r: reachOf(was.size, power), age: was.age + passed })
        }
      }
    }
    for (const storm of storms) {
      const was = this.shown.get(storm.key)?.power ?? 0
      const power = jump ? storm.power : Math.min(was + most, Math.max(was - most, storm.power))
      if (power > 0) {
        this.keep(power === storm.power ? storm : { ...storm, power, r: reachOf(storm.size, power) })
      }
    }
    return this.list
  }

  private keep(storm: SeaStorm): void {
    this.shown.set(storm.key, storm)
    this.list.push(storm)
  }
}
