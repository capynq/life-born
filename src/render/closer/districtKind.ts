import { ERA, PURPOSE } from '../../systems/world/config'
import { KIND } from './kinds'

/* What a purpose builds in its district by era (design 5.4), on most of its lots (the rest stay homes): granaries then greenhouses and vertical farms; sheds, warehouses, then container stacks; ore sheds and pitheads; shrines; barracks then bunkers; workshops, factories, fab halls; lab domes and dishes; hangars; and a capital's civic halls. */
export function districtKind(purpose: number, era: number, u: number): number {
  if (u > 0.8) {
    return -1
  }
  switch (purpose) {
    case PURPOSE.capital:
      return KIND.civic
    case PURPOSE.farming:
      return era >= ERA.space ? KIND.greenhouse : era === ERA.industrial ? KIND.silo : u < 0.45 ? KIND.silo : -1
    case PURPOSE.port:
      return era >= ERA.space ? KIND.container : era === ERA.industrial ? KIND.warehouse : KIND.shed
    case PURPOSE.mining:
      return era >= ERA.industrial ? KIND.workshop : KIND.shed
    case PURPOSE.holy:
      return KIND.shrine
    case PURPOSE.fortress:
      return era >= ERA.industrial ? KIND.bunker : KIND.barracks
    case PURPOSE.industry:
      return era >= ERA.space ? KIND.fab : era === ERA.industrial ? KIND.factory : KIND.workshop
    case PURPOSE.science:
      return KIND.labdome
    case PURPOSE.spaceport:
      return era >= ERA.space ? KIND.hangar : KIND.shed
    default:
      return -1
  }
}
