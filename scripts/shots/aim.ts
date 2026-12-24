import type { Page } from 'playwright-core'
import { frames, sleep, type Booted } from './page'
import { zoomAt, type Select, type Shot, type Span } from './plan'
import { BAKE_QUIET_MS, BAKE_STALE_MS, BAKE_WAIT_MS, BODY_KINDS, WORLD_WAIT_MS } from './shots.constants'

/* What a shot stands on: the zoom "x1" means, the deepest one, and where an unfollowed view stays. */
export interface Aim {
  base: number
  max: number
  follows: boolean
  x: number
  y: number
  worldOn: boolean
  civOn: boolean
}

interface Picked {
  error: string | null
  /* "x1" is the system view, not the zoom the selection left. */
  lone: boolean
}

/* Back to the loaded state: nothing selected, the natural world view, the civilisation map off, the saved view. */
export async function reset(booted: Booted, last: Aim | null): Promise<void> {
  const { page, home } = booted
  if (last === null) {
    return
  }
  if (last.worldOn) {
    await page.evaluate(() => (window as any).__lifeborn.setWorldView('natural'))
  }
  if (last.civOn) {
    await page.keyboard.press('v')
  }
  for (let k = 0; k < 4; k++) {
    await page.keyboard.press('Escape')
    await sleep(250)
  }
  await page.evaluate((v) => (window as any).__shots.camera.place(v.x, v.y, v.zoom), home)
  await sleep(500)
}

async function select(page: Page, wanted: Select): Promise<Picked> {
  if ('kind' in wanted && wanted.kind === 'home') {
    await page.waitForFunction('window.__lifeborn.worlds().worlds.length > 0', undefined, { timeout: 8000 }).catch(() => undefined)
  }
  return page.evaluate(({ wanted, kinds }) => {
    const lb = (window as any).__lifeborn
    const shots = (window as any).__shots
    const done = (lone = false): Picked => ({ error: null, lone })
    const none = (error: string): Picked => ({ error, lone: false })
    const body = (id: number | undefined, what: string): Picked => (id !== undefined && lb.selectBody(id, true) ? done(true) : none(`no ${what}`))
    if ('at' in wanted) {
      shots.camera.place(wanted.at[0], wanted.at[1], shots.camera.zoom)
      return done()
    }
    if ('world' in wanted) {
      return lb.selectWorld(wanted.world[0], wanted.world[1]) ? done() : none(`no world ${wanted.world.join(' slot ')}`)
    }
    if ('id' in wanted) {
      return body(wanted.id, `body ${wanted.id}`)
    }
    const galaxies = [...lb.galaxies()].sort((a: any, b: any) => b.count - a.count || a.uid - b.uid)
    if ('name' in wanted) {
      const text = wanted.name.toLowerCase()
      const galaxy = galaxies.find((g: any) => g.name.toLowerCase() === text)
      if (galaxy !== undefined) {
        return lb.selectGalaxy(galaxy.uid) === null ? none(`cannot select ${wanted.name}`) : done()
      }
      const found = lb.bodies().find((b: any) => shots.names?.nameOfBody(b.id)?.toLowerCase() === text)
      return body(found?.id, `galaxy or body named "${wanted.name}"`)
    }
    const { kind, nth, want } = wanted
    if (kind === 'galaxy') {
      return galaxies[nth] !== undefined && lb.selectGalaxy(galaxies[nth].uid) !== null ? done() : none(`no galaxy number ${nth} (${galaxies.length} here)`)
    }
    if (kind === 'home') {
      const homes = lb.worlds().worlds.filter((r: any) => r.ended < 0).sort((a: any, b: any) => a.host - b.host || a.slot - b.slot)
      return homes[nth] !== undefined && lb.selectWorld(homes[nth].host, homes[nth].slot) ? done() : none(`no living home world number ${nth} (${homes.length} here)`)
    }
    if (kind === 'planet' || kind === 'moon') {
      return lb.selectPlanet(kind === 'moon', want ?? undefined) === null ? none(`no ${kind}`) : done()
    }
    if (kind === 'binary') {
      return body([...lb.pairs()].sort((a: any, b: any) => a.id - b.id)[nth]?.id, `binary number ${nth}`)
    }
    const list = lb.bodies().filter((b: any) => b.kind === kinds[kind]).sort((a: any, b: any) => a.id - b.id)
    return body(list[nth]?.id, `${kind} number ${nth} (${list.length} here)`)
  }, { wanted, kinds: BODY_KINDS })
}

/* Selects the shot's subject and reads what its zooms are counted from. */
export async function aim(booted: Booted, shot: Shot): Promise<Aim> {
  const { page, home } = booted
  let lone = false
  if (shot.select !== null) {
    const picked = await select(page, shot.select)
    if (picked.error !== null) {
      throw new Error(picked.error)
    }
    lone = picked.lone
    await sleep(900)
    await frames(page)
  }
  if (shot.civMap) {
    await page.keyboard.press('v')
  }
  if (shot.worldView !== 'natural') {
    await page.evaluate((view) => (window as any).__lifeborn.setWorldView(view), shot.worldView)
  }
  const counted = shot.select !== null && !('at' in shot.select)
  const read = await page.evaluate(() => {
    const shots = (window as any).__shots
    const { camera, close } = shots
    const follows = (window as any).__lifeborn.selectionState().star !== null
    const body = follows && close !== null ? (close.d.selector.bodyOfSelection() ?? close.self.subject()?.body ?? null) : null
    return { x: camera.x as number, y: camera.y as number, zoom: camera.zoom as number, max: (body === null ? camera.maxZoom : close.targets.capOf(body)) as number, z0: shots.z0 as number, follows }
  })
  if (!shot.selected) {
    await page.keyboard.press('Escape')
    await sleep(600)
  }
  const base = !counted ? home.zoom : lone ? read.z0 : read.zoom
  return { base, max: read.max, follows: read.follows, x: read.x, y: read.y, worldOn: shot.worldView !== 'natural', civOn: shot.civMap }
}

/* Puts the camera at a span's zoom and returns the zoom it got. Past the system view a followed body is locked, as the wheel locks it. */
export function setZoom(page: Page, stand: Aim, span: Span): Promise<{ zoom: number; wanted: number }> {
  const wanted = zoomAt(span, stand.base, stand.max)
  return page.evaluate(({ stand, wanted }) => {
    const shots = (window as any).__shots
    const { camera, close } = shots
    let zoom = wanted
    if (stand.follows && close !== null && zoom > shots.z0) {
      const selector = close.d.selector
      if (selector.bodyOfSelection() === null) {
        selector.applyBody({ starId: (window as any).__lifeborn.selectionState().star, planetIndex: null, moonIndex: null })
      }
      selector.setFollowing(true)
      close.enterLock()
      close.syncMaxZoom()
    }
    zoom = Math.min(zoom, camera.maxZoom)
    if (stand.follows) {
      camera.zoomTo(zoom)
    } else {
      camera.place(stand.x, stand.y, zoom)
    }
    return { zoom: camera.zoom as number, wanted }
  }, { stand, wanted })
}

/* Waits for the sprites and globe pictures to be baked; false when they were still coming after the limit. */
export async function settle(page: Page, minMs: number): Promise<boolean> {
  await frames(page)
  await sleep(minMs)
  const until = Date.now() + BAKE_WAIT_MS
  let quietSince = Date.now()
  while (Date.now() < until) {
    const busy = await page.evaluate((stale) => {
      const shots = (window as any).__shots
      const since = performance.now() - stale
      return (shots.bakerAt > since && shots.baker.waiting > 0) || [...shots.grounds].some((g: any) => g.shotsAt > since && g.pending === true)
    }, BAKE_STALE_MS)
    if (busy) {
      quietSince = Date.now()
    } else if (minMs < BAKE_QUIET_MS || Date.now() - quietSince >= BAKE_QUIET_MS) {
      await frames(page)
      return true
    }
    await sleep(100)
  }
  await frames(page)
  return false
}

const paused = (page: Page): Promise<boolean> => page.evaluate(() => document.querySelector('[data-action="pause"]')?.getAttribute('aria-label') === 'Play')

export async function run(page: Page, yearsPerSecond: number): Promise<void> {
  if (await paused(page)) {
    await page.keyboard.press('Space')
  }
  await page.waitForFunction((years) => {
    const lb = (window as any).__lifeborn
    const pace = lb.paceInfo()
    if (pace === null || pace.resting || pace.rate <= 0) {
      return false
    }
    lb.setYears(years)
    return true
  }, yearsPerSecond, { polling: 'raf' })
}

export async function pause(page: Page): Promise<void> {
  if (!(await paused(page))) {
    await page.keyboard.press('Space')
    await sleep(600)
  }
}

/* Runs the clock until the world time asked for, then stops it. */
export async function waitWorld(page: Page, yearsPerSecond: number, wait: NonNullable<Shot['wait']>): Promise<void> {
  const from = await page.evaluate(() => (window as any).__lifeborn.paceInfo().worldYear as number)
  const target = 'year' in wait ? wait.year : from + wait.years
  await run(page, yearsPerSecond)
  await page.waitForFunction((year) => (window as any).__lifeborn.paceInfo().worldYear >= year, target, { timeout: WORLD_WAIT_MS }).catch(() => {
    throw new Error(`world year ${Math.round(target)} not reached in ${WORLD_WAIT_MS / 1000} s: give a faster clock`)
  })
  await pause(page)
}
