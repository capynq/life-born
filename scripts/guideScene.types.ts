import type { Page } from 'playwright-core'
import type { GuideId } from '../src/ui/guides'

export type Box = { x: number; y: number; w: number; h: number }

export interface Scene {
  img: string
  guide: GuideId
  /* Step names this picture serves; all of the guide's steps not served by another scene when absent. */
  steps?: readonly string[]
  setup(page: Page): Promise<void>
  /* The crop when it is not the guide's window. */
  crop?(page: Page): Promise<Box>
  /* Highlights for steps whose part has no element (canvas marks), or whose picture shows what the part opens. */
  marks?(page: Page, crop: Box): Promise<Record<string, Box | null>>
  /* Keep the map canvas visible. */
  canvas?: boolean
  /* The windows of the picture when they are more than the guide's own: every other one is hidden, so that no neighbour's edge shows. */
  windows?: readonly string[]
  /* The clock runs while the picture is taken. */
  running?: boolean
}
