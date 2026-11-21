import type { Region } from '../engine/region'

export const GALAXY_A_ID = 'galaxyA'

export function galaxyA(region: Region): boolean {
  return region.featureState[GALAXY_A_ID] === true && region.cosmic !== null
}
