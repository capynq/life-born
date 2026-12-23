import { CIV_HUES } from '../../render/civInk'
import type { PlanetClass } from '../../systems/types'
import { PLANET_CLASS_LABEL } from '../describePlanet'
import type { FeedDraft, FeedEntry, FeedWorld } from '../feedTypes'
import { BURST_SCENE, PIN_SCENE, STORY_SCENES, SUBJECT_SCENE, type StoryScene } from './scene.constants'

/* What a story row keeps of its event for its picture, read once when the row is made, so the picture never changes after: the scene where the event itself says it, and the subject's own facts (a star's heat, a world's kind, water, warmth and seed, the map hues of one or two peoples). */
export interface StoryLook {
  scene?: StoryScene
  seed?: number
  tempK?: number
  cls?: PlanetClass
  wet?: boolean
  hue?: number
  hue2?: number
}

export interface SceneSubject extends StoryLook {
  scene: StoryScene
  seed: number
}

const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value)
const hueLike = (value: unknown): value is number => Number.isInteger(value) && (value as number) >= 0 && (value as number) < CIV_HUES

/* A look read from a save: only the facts this game can paint, since a newer or an edited save may hold others. */
export function checkedLook(raw: unknown): StoryLook | undefined {
  if (typeof raw !== 'object' || raw === null) {
    return undefined
  }
  const { scene, seed, tempK, cls, wet, hue, hue2 } = raw as Record<string, unknown>
  return {
    ...(STORY_SCENES.includes(scene as StoryScene) ? { scene: scene as StoryScene } : {}),
    ...(finite(seed) ? { seed } : {}),
    ...(finite(tempK) && tempK > 0 ? { tempK } : {}),
    ...(typeof cls === 'string' && Object.hasOwn(PLANET_CLASS_LABEL, cls) ? { cls: cls as PlanetClass } : {}),
    ...(typeof wet === 'boolean' ? { wet } : {}),
    ...(hueLike(hue) ? { hue } : {}),
    ...(hueLike(hue2) ? { hue2 } : {}),
  }
}

/* The hues of the peoples in an event, in its order; one without a hue on the map leaves its place to the scene. */
export function huesOf(hues: readonly number[]): StoryLook {
  const [hue = -1, hue2 = -1] = hues
  return { ...(hue < 0 ? {} : { hue }), ...(hue2 < 0 ? {} : { hue2 }) }
}

/* The picture of a row: the scene its event named, else its pin's, its burst's or its subject's, and a seed of its own where the subject gave none. */
export function sceneOf(entry: Pick<FeedEntry, 'id' | 'subject' | 'pin' | 'burst' | 'look'>): SceneSubject {
  const { look, pin, burst, subject } = entry
  const scene = look?.scene ?? (pin !== undefined ? PIN_SCENE[pin] : burst !== undefined ? BURST_SCENE[burst] : SUBJECT_SCENE[subject.kind])
  return { ...look, scene, seed: look?.seed ?? (subject.id >= 0 ? subject.id : entry.id) }
}

/* A new row's look: its subject as it is now, under what the event itself says. */
export function lookOfDraft(draft: Pick<FeedDraft, 'subject' | 'look'>, world: Pick<FeedWorld, 'lookOf'>): StoryLook | undefined {
  const seen = draft.subject.kind === 'none' ? undefined : world.lookOf?.(draft.subject)
  return seen === undefined ? draft.look : { ...seen, ...draft.look }
}

export function keyOfScene(s: SceneSubject): string {
  return `${s.scene}|${s.seed}|${Math.round(s.tempK ?? 0)}|${s.cls ?? ''}|${s.wet ?? ''}|${s.hue ?? ''}|${s.hue2 ?? ''}`
}
