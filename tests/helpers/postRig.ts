import { expect, spyOn } from 'bun:test'
import type { Journey } from '../../src/story/journey'
import type { Coming } from '../../src/story/jump/coming'
import type { There } from '../../src/story/jump/there'
import type { StoryState } from '../../src/story/keep/storyState'
import type { Pose } from '../../src/story/paint/shipPaint'
import type { SkyView } from '../../src/story/sky/view'
import type { Post } from '../../src/story/station/post'
import { keptAt, storyRig, type Rig } from './storyRig'

export interface Inside {
  resume(story: StoryState, lastsS: number): boolean
  kept(): { story: StoryState } | null
  refresh(): void
  reach(there: There, view: SkyView, ship: Pose, coming: Coming): void
}

export type Stay = NonNullable<Journey['stay']>

export const inside = (journey: Journey): Inside => journey as unknown as Inside
export const stayOf = (r: Rig): Stay => r.journey.stay as Stay
export const postOf = (r: Rig): Post | null => (r.journey.stay?.landings as unknown as { ports: { post: Post | null } }).ports.post
export const free = (r: Rig): boolean => r.journey.stay !== null && r.loop.now === r.journey.stay.landings
export const storyOf = (r: Rig): StoryState => (inside(r.journey).kept() as { story: StoryState }).story

/* She is at a star that has a dark station. */
export function begun(more: Partial<StoryState> = {}, pictures: object = {}): Rig {
  const r = storyRig(false, pictures)
  expect(inside(r.journey).resume(keptAt(r, more), 0)).toBe(true)
  expect(r.until(() => free(r))).toBe(true)
  const story = storyOf(r)
  const finds = r.journey.voyage.placed(stayOf(r).scene.flight.system, story.finds as NonNullable<StoryState['finds']>)
  expect(inside(r.journey).resume({ ...story, finds, grown: { ...r.journey.voyage.grown } }, 0)).toBe(true)
  expect(r.until(() => free(r))).toBe(true)
  return r
}

/* What stands there is painted and seen: with the clock stopped, a few pictures are enough for all of it. */
export function stands(r: Rig): Post {
  const post = postOf(r) as Post
  const clock = spyOn(performance, 'now').mockReturnValue(0)
  r.tick()
  r.tick()
  clock.mockRestore()
  expect(r.until(() => post.berth.there === 1, 200)).toBe(true)
  return post
}

/* She stands so many radii from the clamp, as fast as it. */
export function beside(r: Rig, radii: number): Post {
  const post = stands(r)
  const { berth } = post
  Object.assign(stayOf(r).scene.flight.ship, { x: berth.x - radii * berth.world.r, y: berth.y, vx: berth.vx, vy: berth.vy })
  return post
}

/* She lies at it, and all of it is painted. */
export function alongside(r: Rig): Post {
  const post = beside(r, 0.02)
  expect(r.until(() => post.berth.near === 1 && post.cues().length > 0, 600)).toBe(true)
  return post
}

/* The pilot has stepped out of her. */
export function outside(r = begun()): { r: Rig; post: Post } {
  const post = alongside(r)
  r.press('KeyE')
  r.tick()
  expect(post.out).toBe(true)
  return { r, post }
}
