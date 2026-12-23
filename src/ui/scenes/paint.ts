import { PALETTE_HEX, PALETTE_RGB } from '../../render/palette'
import { pixelDataUrl } from '../pixelCanvas'
import { SCENE_ART, SceneBrush } from './brush'
import { keyOfScene, type SceneSubject } from './look'
import { PEOPLE_SCENES } from './peopleScenes'
import type { StoryScene } from './scene.constants'
import { SKY_SCENES } from './skyScenes'
import { STAR_SCENES } from './starScenes'
import { groundSteps, WORLD_SCENES } from './worldScenes'

const SCENES: Readonly<Record<StoryScene, (b: SceneBrush, s: SceneSubject) => void>> = { ...STAR_SCENES, ...SKY_SCENES, ...WORLD_SCENES, ...PEOPLE_SCENES }
/* More than the story can hold rows; the oldest picture goes first. */
const KEPT = 480

export function paintScene(s: SceneSubject): Uint8Array {
  const brush = new SceneBrush()
  SCENES[s.scene](brush, s)
  return brush.fb.pixels
}

function hexOf(ink: number): string {
  return ink < PALETTE_HEX.length ? PALETTE_HEX[ink] : `rgb(${PALETTE_RGB[ink * 3]},${PALETTE_RGB[ink * 3 + 1]},${PALETTE_RGB[ink * 3 + 2]})`
}

function urlOf(s: SceneSubject): string {
  const inks = paintScene(s)
  return pixelDataUrl(SCENE_ART, SCENE_ART, (x, y) => hexOf(inks[y * SCENE_ART + x]))
}

function attempt<T>(make: () => T): T | undefined {
  try {
    return make()
  } catch {
    return undefined
  }
}

/* The story's pictures: each painted once and kept by its subject; one that cannot be painted shows a plain star instead and is not kept. A new one is painted in its own turn after the list is up, a world's ground a turn before, so opening the story never holds a frame. */
export class ScenePictures {
  private readonly urls = new Map<string, string>()
  private readonly waiting = new Map<string, ((url: string) => void)[]>()
  private readonly steps: (() => void)[] = []
  private running = false

  constructor(private readonly later: (run: () => void) => void = (run) => void setTimeout(run, 0)) {}

  /* Hands over the picture at once when it is there, else when it is painted. */
  want(s: SceneSubject, take: (url: string) => void): void {
    const key = keyOfScene(s)
    const url = this.urls.get(key)
    if (url !== undefined) {
      take(url)
      return
    }
    const queue = this.waiting.get(key)
    if (queue !== undefined) {
      queue.push(take)
      return
    }
    this.waiting.set(key, [take])
    this.steps.push(...groundSteps(s).map((step) => () => void attempt(step)), () => this.finish(key, s))
    if (!this.running) {
      this.running = true
      this.later(this.turn)
    }
  }

  private readonly turn = (): void => {
    try {
      this.steps.shift()?.()
    } finally {
      this.running = this.steps.length > 0
      if (this.running) {
        this.later(this.turn)
      }
    }
  }

  private finish(key: string, s: SceneSubject): void {
    const takers = this.waiting.get(key) ?? []
    this.waiting.delete(key)
    const own = attempt(() => urlOf(s))
    if (own !== undefined) {
      this.keep(key, own)
    }
    const url = own ?? urlOf({ scene: 'star', seed: 0 })
    for (const take of takers) {
      take(url)
    }
  }

  private keep(key: string, url: string): void {
    if (this.urls.size >= KEPT) {
      const oldest = this.urls.keys().next().value
      if (oldest !== undefined) {
        this.urls.delete(oldest)
      }
    }
    this.urls.set(key, url)
  }
}
