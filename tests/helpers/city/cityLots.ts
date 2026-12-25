import type { TownGuide } from '../../../src/render/closer/bake/guide'
import { layLots, makeLayers, type Layers } from '../../../src/render/closer/layers'
import { townHere } from '../../../src/render/closer/scene/townHere'
import type { CloserCity } from '../../../src/render/closer/types'
import type { LotWay } from '../../../src/render/way/lotWay'

/* The lots of one city as the page shows them, record by record, without the picture. */
export class CityLots {
  readonly guide: TownGuide
  readonly layers: Layers

  constructor(city: CloserCity) {
    this.guide = townHere(city).guide as TownGuide
    this.layers = makeLayers(this.guide.count)
  }

  show(city: CloserCity, way: LotWay | null = null): string {
    layLots(city, this.guide, this.guide, this.layers)
    const shown = way?.follow(city, this.layers, this.guide.d) ?? city
    return this.text(shown)
  }

  /* All that a picture of the town is made from. */
  private text(shown: CloserCity): string {
    const { site: _, ...record } = shown
    return JSON.stringify({ ...this.layers, status: Array.from(this.layers.status), era: Array.from(this.layers.era), district: Array.from(this.layers.district), rise: Array.from(this.layers.rise), record })
  }
}
