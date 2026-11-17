import type { Region } from '../engine/region'

export const FUEL_COMPONENT = 'stellarFuel'

export function fuelOf(region: Region, id: number): number {
  if (!region.hasComponent(FUEL_COMPONENT)) {
    return 0
  }
  return region.component<number>(FUEL_COMPONENT).get(id) ?? 0
}

export function setFuel(region: Region, id: number, fuel: number): void {
  if (!region.hasComponent(FUEL_COMPONENT)) {
    return
  }
  region.component<number>(FUEL_COMPONENT).set(id, fuel)
}
