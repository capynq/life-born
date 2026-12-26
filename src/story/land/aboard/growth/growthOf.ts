import type { Ages } from '../ages/ages'
import { Bare } from './bare'
import type { Growth } from './growth'
import { Homes } from './homes'
import { Wood } from './wood'

export function growthOf({ kind, living, stages }: Ages, share: number): Growth {
  return kind === 'wood' ? new Wood(share, stages) : kind === 'homes' ? new Homes(share, living) : new Bare(1)
}
