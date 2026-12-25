import type { CloserFrame } from '../frame'
import type { MatName } from '../mats.constants'
import type { Stand } from '../town/stand'
import type { CloserSite } from '../types'

/* What a town is for good: its ground, its people's way of building, its seed. */
export interface TownKey {
  site: CloserSite
  family: number
  seed: number
  port: boolean
}

/* What colours the bare ground of a world, and how much. */
export interface GroundTint {
  rgb: readonly [number, number, number]
  amount: number
}

/* The light over a town: where the star stands (light/sun.ts), its colour, the turn of the year (0 spring to 4) and how much of a year the world has; the colour of the world's rock and dust; and the colours of the people. */
export interface Light {
  side: number
  up: number
  tint: readonly [number, number, number]
  season: number
  turns: number
  rock: GroundTint | null
  ink: Partial<Record<MatName, string>>
}

/* One picture asked for: what stands, in what frame, under what light. */
export interface BakeAsk {
  frame: CloserFrame
  town: Stand
  light: Light
}
