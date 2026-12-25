import { lineToWorker, type BakeLine } from '../render/closer/bake/line'
import { townKeyOf, townText } from '../render/closer/scene/townKey'
import { TownScene } from '../render/closer/scene/townScene'
import type { CloserCity } from '../render/closer/types'
import type { Fault } from '../worker/fault'
import { BAKE_FAILED, SCENES_KEPT } from './citySurface.constants'
import { reportFault } from './faults'

/* The towns of the city view (LB-149): the last few looked at, with their last pictures, and the baker on his own thread who makes them. */
export class CityScenes {
  /* The clouds' own shape, made by the baker and sent with the first town. */
  clouds: Uint8Array | null = null
  private readonly scenes = new Map<string, TownScene>()
  /* Towns given up, by their keys, so that one looked at again does not cost another baker. */
  private readonly lost = new Set<string>()
  private line: BakeLine | null = null
  private made = 0

  constructor(private readonly makeLine: () => BakeLine = lineToWorker, private readonly tell: (fault: Fault) => void = reportFault) {}

  /* Begins the baker's thread, so its code is in by the first order. */
  start(): BakeLine {
    if (this.line === null) {
      this.line = this.makeLine()
      this.line.deliver((d) => {
        this.clouds = d.clouds ?? this.clouds
        let lost = false
        for (const [key, scene] of this.scenes) {
          if (scene.id === d.town) {
            scene.take(d)
            lost = scene.lost
            if (lost && d.fault?.kind !== 'none') {
              this.lost.add(key)
            }
          }
        }
        if (d.fault !== null) {
          this.tell({ where: 'page', message: d.fault.kind === 'none' ? BAKE_FAILED.none : lost ? BAKE_FAILED.lost : BAKE_FAILED.again, stack: d.fault.why })
        }
      })
    }
    return this.line
  }

  of(city: CloserCity): TownScene {
    const key = townText(city)
    let scene = this.scenes.get(key)
    if (scene === undefined) {
      scene = new TownScene(++this.made, townKeyOf(city), this.start(), this.lost.has(key))
      if (this.scenes.size >= SCENES_KEPT) {
        this.scenes.delete(this.scenes.keys().next().value as string)
      }
    }
    this.scenes.delete(key)
    this.scenes.set(key, scene)
    return scene
  }

  /* The longest any kept town's last picture took to bake, in ms. */
  get bakeMs(): number {
    let most = 0
    this.scenes.forEach((s) => (most = Math.max(most, s.bakeMs)))
    return most
  }
}
