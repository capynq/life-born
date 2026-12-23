import { readFileSync } from 'node:fs'
import type { Browser, BrowserContext, Page } from 'playwright-core'
import type { Shot } from './plan'
import { HIDE_CSS, OPEN_WAIT_MS, PAGE_MODULES, PAGE_QUERY, SETTINGS_KEY } from './shots.constants'

export interface View {
  x: number
  y: number
  zoom: number
}

export interface Booted {
  page: Page
  context: BrowserContext
  /* Page errors since the last take. */
  errors: string[]
  /* Times Vite reloaded or swapped code under the page since it loaded. */
  disturbed(): number
  /* The saved view, where a shot with no subject stands. */
  home: View
}

export const sleep = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms))

export const frames = (page: Page, n = 3): Promise<void> =>
  page.evaluate((k) => new Promise<void>((done) => {
    let left = k
    const step = (): void => (left-- <= 0 ? done() : void requestAnimationFrame(step))
    step()
  }), n)

/* In the page: keeps hold of the running renderer, camera, close-up and name book through their prototypes, and stands the galaxy discs unturned (the turn gathered before the pause differs from run to run). A tree that lacks a part only loses what needs it. */
async function instrument(page: Page): Promise<string[]> {
  return page.evaluate(async (paths) => {
    const w = window as any
    const seen = (w.__shots = { renderer: null as any, camera: null as any, close: null as any, names: null as any, baker: null as any, bakerAt: 0, grounds: new Set<any>(), z0: 400, urlOf: (path: string): string => performance.getEntriesByType('resource').map((e) => e.name).filter((n) => new URL(n).pathname === path).pop() ?? path })
    const missing: string[] = []
    const patch = async (path: string, name: string, method: string, before: (self: any, args: any[]) => void): Promise<void> => {
      try {
        const proto = (await import(/* @vite-ignore */ seen.urlOf(path)))[name].prototype
        const kept = proto[method]
        if (typeof kept !== 'function') {
          throw new Error('gone')
        }
        proto[method] = function (this: unknown, ...args: unknown[]) {
          before(this, args)
          return kept.apply(this, args)
        }
      } catch {
        missing.push(`${name}.${method}`)
      }
    }
    await patch(paths.scene, 'SceneRenderer', 'draw', (self, args) => {
      seen.renderer = self
      seen.camera = args[1]
    })
    await patch(paths.track, 'FormTrack', 'step', (self, args) => {
      self.turn = 0
      args[2] = 0
    })
    await patch(paths.close, 'CloseUp', 'beginFrame', (self) => (seen.close = self))
    /* When each last worked: a bake that nothing asks for any more stays unfinished for good and is not waited for. */
    await patch(paths.ground, 'GroundView', 'update', (self) => {
      self.shotsAt = performance.now()
      seen.grounds.add(self)
    })
    await patch(paths.baker, 'GalaxyBaker', 'pump', (self) => {
      seen.baker = self
      seen.bakerAt = performance.now()
    })
    for (const method of ['observeFrame', 'recordOfBody', 'bodyName']) {
      await patch(paths.book, 'NameBook', method, (self) => (seen.names = self))
    }
    try {
      seen.z0 = (await import(/* @vite-ignore */ seen.urlOf(paths.view))).Z0
    } catch {
      missing.push('Z0')
    }
    return missing
  }, PAGE_MODULES)
}

/* The pointer rests on a part of the HUD that is no button, so that nothing on the map is hovered. */
async function park(page: Page, [width, height]: readonly [number, number]): Promise<void> {
  const at = await page.evaluate(({ w, h }) => {
    for (let y = h - 3; y > h - 200; y -= 6) {
      for (let x = 4; x < w; x += 12) {
        const on = document.elementFromPoint(x, y)
        if (on !== null && on.closest('#ui') !== null && on.closest('button, input, [role="button"], a') === null) {
          return { x, y }
        }
      }
    }
    return null
  }, { w: width, h: height })
  await page.mouse.move(at?.x ?? 1, at?.y ?? height - 1)
}

/* The save as this tree writes it again with the clock stopped, so every run shows the saved step. */
function pausedSave(page: Page, save: string): Promise<{ b64: string; view: View }> {
  return page.evaluate(async ({ b64, path }) => {
    const url = performance.getEntriesByType('resource').map((e) => e.name).filter((n) => new URL(n).pathname === path).pop() ?? path
    const codec = await import(/* @vite-ignore */ url)
    const record = await codec.readUniverseFile(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)))
    const { x, y, zoom } = record.page.view
    record.page.view = { x, y, zoom, speed: 0, selectedBody: null, following: false }
    const out: Uint8Array = await codec.writeUniverseFile(record)
    let text = ''
    for (let i = 0; i < out.length; i += 32768) {
      text += String.fromCharCode(...out.subarray(i, i + 32768))
    }
    return { b64: btoa(text), view: { x, y, zoom } }
  }, { b64: readFileSync(save).toString('base64'), path: PAGE_MODULES.codec })
}

export async function boot(browser: Browser, url: string, shot: Shot): Promise<Booted> {
  const [width, height] = shot.window
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, reducedMotion: shot.reducedMotion ? 'reduce' : 'no-preference' })
  const settings = { uiScale: shot.uiScale, motion: shot.reducedMotion ? 'on' : 'off', nebulae: shot.nebulae, clouds: true, quiet: false, autosave: false, director: false }
  await context.addInitScript(({ key, value }) => {
    localStorage.setItem(key, value)
    performance.setResourceTimingBufferSize(20000)
  }, { key: SETTINGS_KEY, value: JSON.stringify(settings) })
  const page = await context.newPage()
  page.setDefaultTimeout(30000)
  const errors: string[] = []
  let swaps = 0
  let loaded = false
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (/\[vite\] (hot updated|css hot updated|server connection lost)/.test(m.text())) {
      swaps++
    }
  })
  page.on('framenavigated', (frame) => {
    if (loaded && frame === page.mainFrame()) {
      swaps++
    }
  })
  await page.goto(`${url}${PAGE_QUERY}`, { waitUntil: 'load', timeout: 60000 })
  await page.waitForFunction('window.__lifeborn?.frame() != null', undefined, { timeout: OPEN_WAIT_MS }).catch(() => {
    throw new Error(`the game did not start in this tree: ${errors.join('; ') || 'no page error'}`)
  })
  const paused = await pausedSave(page, shot.save)
  await page.keyboard.press(',')
  await sleep(500)
  const [chooser] = await Promise.all([page.waitForEvent('filechooser', { timeout: 10000 }), page.getByRole('button', { name: /Open…/ }).first().click()])
  await chooser.setFiles({ name: 'shot.lifeborn', mimeType: 'application/octet-stream', buffer: Buffer.from(paused.b64, 'base64') })
  try {
    await page.getByRole('button', { name: 'Continue' }).first().click({ timeout: OPEN_WAIT_MS })
    await page.waitForFunction('window.__lifeborn?.bodies().length > 100', undefined, { timeout: OPEN_WAIT_MS })
  } catch {
    const shown = await page.evaluate(() => document.querySelector<HTMLElement>('#ui')?.innerText.replace(/\s+/g, ' ').slice(0, 160) ?? '').catch(() => '')
    throw new Error(`the save did not open in this tree; the page shows: ${[shown, ...errors].join('; ')}`)
  }
  /* Opening a save reloads the page (reloadWith), so only a load after this one is Vite's doing. */
  loaded = true
  await page.addStyleTag({ content: HIDE_CSS })
  const missing = await instrument(page)
  if (missing.length > 0) {
    console.log(`  note: this tree has no ${missing.join(', ')}`)
  }
  /* One notch of the wheel: until the player touches the camera, the opening framing takes it back from any pose. */
  await page.mouse.move(width / 2, height / 2)
  await page.mouse.wheel(0, -100)
  await sleep(800)
  await park(page, shot.window)
  await page.waitForFunction('window.__shots.camera !== null', undefined, { timeout: 15000 })
  await sleep(2500)
  return { page, context, errors, disturbed: () => swaps, home: paused.view }
}
