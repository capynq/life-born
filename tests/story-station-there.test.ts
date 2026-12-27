import { afterAll, beforeAll, describe, expect, spyOn, test } from 'bun:test'
import { landfall } from '../src/story/jump/landfall'
import { Moving } from '../src/story/keep/moving'
import { Waking } from '../src/story/keep/waking'
import { Screen } from '../src/story/base/screen'
import { CATCH } from '../src/story/station/berth.constants'
import type { Post } from '../src/story/station/post'
import type { Founding, Site } from '../src/story/station/reach/founding'
import { alongside, begun, free, inside, postOf, stands, stayOf, storyOf } from './helpers/postRig'
import { standInPage, type Rig } from './helpers/storyRig'

let leavePage = (): void => undefined
beforeAll(() => {
  leavePage = standInPage()
})
afterAll(() => leavePage())

const by = (r: Rig, post: Post): void => {
  const { berth } = post
  Object.assign(stayOf(r).scene.flight.ship, { x: berth.x, y: berth.y, vx: berth.vx, vy: berth.vy })
}

describe('a station that is still being painted', () => {
  test('neither holds her nor draws the view nor shows a key, and does all that once it is seen', () => {
    const r = begun()
    const post = postOf(r) as Post
    /* Not one stroke of it is made as long as this holds. */
    const work = spyOn(post.made, 'work').mockReturnValue(undefined)
    for (let k = 0; k < 120; k++) {
      by(r, post)
      r.tick()
      expect([post.made.whole, post.berth.state, post.berth.near, post.cues().length, post.offer]).toEqual([false, 'free', 0, 0, null])
    }
    work.mockRestore()
    stands(r)
    by(r, post)
    expect(r.until(() => post.berth.state === 'held', 300)).toBe(true)
  })

  test('one she was kept at is there with the first picture of it, and has her again', () => {
    const r = begun()
    alongside(r)
    const story = storyOf(r)
    expect(inside(r.journey).resume(story, 0)).toBe(true)
    const post = postOf(r) as Post
    expect([post.made.whole, post.berth.there]).toEqual([true, 1])
    expect(post.berth.away(stayOf(r).scene.flight.ship.x, stayOf(r).scene.flight.ship.y)).toBeLessThan(CATCH.again)
    expect(r.until(() => free(r) && post.berth.state === 'held', 900)).toBe(true)
  })
})

describe('made a step a frame', () => {
  const foundingOf = (r: Rig): Founding => (r.journey as unknown as { founding: Founding }).founding

  test('what stands at a star is there with the last step, and only once', () => {
    const r = begun()
    const stay = stayOf(r)
    let founded = false
    const posts: unknown[] = []
    const site = { ...stay, landings: { get founded() { return founded }, founds: (post: unknown) => { founded = true; posts.push(post) } } } as unknown as Site
    const founding = foundingOf(r)
    founding.soon(site)
    expect(posts.length).toBe(0)
    for (let k = 0; k < 6; k++) {
      founding.step()
    }
    expect(posts.length).toBe(1)
    /* She has left before it was made: nothing comes of it. */
    founded = false
    founding.soon(site)
    founding.soon(null)
    founding.step()
    expect(posts.length).toBe(1)
  })

  test('she comes to rest beside the world it will go round, before it is there', () => {
    const r = begun()
    const stay = stayOf(r)
    const { flight } = stay.scene
    const world = foundingOf(r).round(stay)!
    expect(world).toBe((postOf(r) as Post).berth.world)
    const at = (round: typeof world | null): number => {
      landfall(flight, 1, 720, 450, round)
      return Math.hypot(flight.ship.x - world.x, flight.ship.y - world.y) / world.r
    }
    const others = flight.system.worlds.filter((w) => w !== world && w.moon < 0)
    expect(others.length).toBeGreaterThan(0)
    const there = at(world)
    others.forEach((w) => expect(at(w)).toBeGreaterThan(there))
  })

  test('other worlds while she lies there: her last picture stands, never black, until all is made again and has her', () => {
    let cleared = 0
    const r = begun({}, { open: () => void cleared++ })
    alongside(r)
    const { journey, screen } = r
    const [was, post] = [stayOf(r), postOf(r)]
    was.watch.against = () => 'others'
    cleared = 0
    inside(journey).refresh()
    const moving = r.loop.now
    /* Her world still stands behind the station when that picture is taken. */
    expect(cleared).toBe(0)
    expect([moving instanceof Moving, moving?.place, journey.stay === was]).toEqual([true, was.landings.place, true])
    r.tick()
    const stood = screen.px32.slice()
    expect(stood.some((k) => k !== 0xff000000)).toBe(true)
    let frames = 0
    while (r.loop.now === moving && frames < 900) {
      /* Asked again meanwhile, it does not begin anew. */
      inside(journey).refresh()
      expect([journey.stay === was, screen.px32.every((k, n) => k === stood[n])]).toEqual([true, true])
      r.tick()
      frames++
    }
    expect(frames).toBeGreaterThan(3)
    const now = postOf(r) as Post
    expect([journey.stay === was, now === post, now.made.whole, now.berth.there]).toEqual([false, false, true, 1])
    expect(r.until(() => free(r) && now.berth.state === 'held', 900)).toBe(true)
    /* And the next time as well. */
    stayOf(r).watch.against = () => 'others'
    inside(journey).refresh()
    expect(r.loop.now).toBeInstanceOf(Moving)
  })

  test('a waking goes on by one step for each picture, however often the page steps', () => {
    let steps = 0
    const waking = new Waking(() => void steps++)
    const s = new Screen()
    s.size(8, 8)
    for (let k = 0; k < 5; k++) {
      waking.step()
      waking.step()
      waking.step()
      waking.paint(s)
    }
    expect(steps).toBe(5)
  })
})
