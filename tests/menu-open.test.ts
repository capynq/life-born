import { afterEach, beforeEach, describe, expect, spyOn, test } from 'bun:test'
import { OpenMenu } from '../src/app/menu/openMenu'
import { StartMenu } from '../src/app/menu/startMenu'
import { Framebuffer } from '../src/render/framebuffer'
import { MenuStage, type StagePicture } from '../src/render/menu/menuStage'
import type { TouchScene } from '../src/render/touch/touchScene'
import type { BootPlan, KeptState, MenuChoice, MenuOffer } from '../src/save/boot'
import type { SaveIndexEntry, SaveRecord } from '../src/save/format'
import type { StartEnv } from '../src/save/startup'
import { FILE_FAILED, KEPT_TOOLS, OPEN_FILE, QUESTIONS, ROOM, SHUT_LINES } from '../src/ui/menu/menu.constants'
import { StubElement, withStubDom } from './helpers/stubDom'

const globals = globalThis as unknown as Record<string, unknown>
const HELD = ['window', 'location', 'requestAnimationFrame', 'cancelAnimationFrame'] as const
const held = HELD.map((name) => globals[name])

/* The window: what listens on it, and the frames asked of it. */
class StubPage {
  readonly innerWidth = 900
  readonly innerHeight = 600
  readonly devicePixelRatio = 1
  readonly heard: [string, (event: never) => void][] = []
  frames: ((now: number) => void)[] = []
  now = 1e9

  addEventListener(type: string, act: (event: never) => void, more?: { signal?: AbortSignal }): void {
    this.heard.push([type, act])
    more?.signal?.addEventListener('abort', () => this.removeEventListener(type, act))
  }

  removeEventListener(type: string, act: (event: never) => void): void {
    const at = this.heard.findIndex(([name, one]) => name === type && one === act)
    if (at >= 0) {
      this.heard.splice(at, 1)
    }
  }

  /* True when the key went on to whatever listens below the menu. */
  key(key: string): boolean {
    let on = true
    const event = { key, preventDefault: () => {}, stopImmediatePropagation: () => void (on = false) }
    this.heard.filter(([type]) => type === 'keydown').forEach(([, act]) => act(event as never))
    return on
  }

  run(seconds: number): void {
    for (let passed = 0; passed < seconds; passed += 0.1) {
      this.now += 100
      this.frames.splice(0).forEach((act) => act(this.now))
    }
  }
}

const SNAPSHOT = { bodies: { count: 0, arrays: {} }, featureState: {} }
const entry = (key: string, savedAt: number): SaveIndexEntry => ({ key, seed: savedAt, mode: 'explore', savedAt, summary: { epochTime: 1, stars: 5, galaxies: 0 } }) as SaveIndexEntry
const ready = (one: SaveIndexEntry): KeptState => ({ kind: 'ready', record: { ...one, snapshot: SNAPSHOT, page: { view: { x: 0, y: 0, zoom: 1, speed: 0 } } } as unknown as SaveRecord })
const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0))

let page: StubPage

function menuOver(root: StubElement, change: Partial<MenuOffer> = {}, keys: readonly string[] = ['new', 'old', 'mid']) {
  const stubPage = page
  Object.assign(document, { addEventListener: (...heard: Parameters<StubPage['addEventListener']>) => stubPage.addEventListener(...heard) })
  const ages: Record<string, number> = { new: 9, old: 2, mid: 5 }
  const kept = keys.map((key) => entry(key, ages[key])).map((one) => ({ entry: one, read: async () => ready(one) }))
  const menu = new StartMenu(() => root as unknown as HTMLElement)
  const chosen: MenuChoice[] = []
  void menu.show({ kept, seed: 3, asks: null, openFile: async () => null, giveFile: async () => {}, ...change }).then((choice) => chosen.push(choice))
  const seen = (node: StubElement | null): boolean => node === null || (!node.hidden && seen(node.parentElement))
  const says = (text: string): boolean => root.find((node) => node.textContent === text && seen(node)).length > 0
  const button = (label: string): StubElement => root.find((node) => node.tag === 'button' && (node.textContent === label || node.getAttribute('aria-label') === label))[0]
  const at = (): StubElement | null => document.activeElement as unknown as StubElement | null
  const frame = root.find((node) => node.className === 'menu-frame')[0] as unknown as { inert: boolean }
  return { menu, chosen, says, button, at, frame }
}

/* `withStubDom` takes the stub page away as soon as `run` returns, so it is put back while `run` waits. */
async function onPage(run: (root: StubElement) => Promise<void>): Promise<void> {
  const names = ['document', 'HTMLElement', 'HTMLButtonElement'] as const
  const take = (): unknown[] => names.map((name) => globals[name])
  const put = (values: readonly unknown[]): void => names.forEach((name, k) => void (globals[name] = values[k]))
  const real = take()
  const { stubs, done } = withStubDom((root) => ({ done: run(root), stubs: take() }))
  put(stubs)
  try {
    await done
  } finally {
    put(real)
  }
}

describe('the menu on the page', () => {
  const stage = [spyOn(MenuStage.prototype, 'paint'), spyOn(MenuStage.prototype, 'resize'), spyOn(MenuStage.prototype, 'whole')]

  beforeEach(() => {
    page = new StubPage()
    stage.forEach((spy) => spy.mockImplementation(() => {}))
    globals.window = page
    globals.location = { search: '' }
    globals.requestAnimationFrame = (act: (now: number) => void) => page.frames.push(act)
    globals.cancelAnimationFrame = () => void (page.frames = [])
  })

  afterEach(() => {
    stage.forEach((spy) => spy.mockRestore())
    HELD.forEach((name, k) => void (globals[name] = held[k]))
  })

  test('no key reaches what listens below it', () =>
    onPage(async (root) => {
      menuOver(root)
      expect(['Enter', ' ', 'Escape', 'ArrowLeft', 'Tab', 'b'].filter((key) => page.key(key))).toEqual([])
      await settle()
    }))

  test('the save the question names is the one given up, whatever is pressed behind it', () =>
    onPage(async (root) => {
      const { chosen, button } = menuOver(root)
      await settle()
      root.find((node) => node.className === 'menu-card menu-mode')[1].click()
      expect(root.find((node) => node.classList.contains('is-going'))).toHaveLength(1)
      root.find((node) => node.className.includes('menu-kept-card')).forEach((card) => {
        card.fire('focus')
        card.click()
      })
      button(ROOM.begin).click()
      page.run(3)
      await settle()
      expect(chosen).toEqual([{ kind: 'new', mode: 'explore', replaces: 'old' }])
    }))

  test('a link without room opens it on the question', () =>
    onPage(async (root) => {
      const { says, at } = menuOver(root, { asks: 'explore' })
      await settle()
      expect([says(QUESTIONS.room.title), at()?.textContent]).toEqual([true, ROOM.back])
      page.key('Escape')
      expect(says(QUESTIONS.room.title)).toBe(false)
    }))

  test('Continue reads the save anew, and one that is gone by then stays shut', () =>
    onPage(async (root) => {
      const one = entry('new', 9)
      const states: KeptState[] = [ready(one), { kind: 'gone' }]
      const { chosen, says } = menuOver(root, { kept: [{ entry: one, read: async () => states.shift() as KeptState }] })
      await settle()
      page.key('Enter')
      await settle()
      page.run(3)
      await settle()
      expect([chosen, says(SHUT_LINES.gone), states]).toEqual([[], true, []])
    }))

  test('while a file is asked about nothing in it can be reached; then the focus comes back', () =>
    onPage(async (root) => {
      let answer = (_: string | null): void => {}
      const { button, frame, says, at, chosen } = menuOver(root, { openFile: () => new Promise((resolve) => void (answer = resolve)) })
      button(OPEN_FILE).fire('focus')
      button(OPEN_FILE).click()
      expect([frame.inert, page.key('Enter')]).toEqual([true, true])
      root.find((node) => node.className.includes('menu-kept-card'))[0].click()
      answer('Nothing was opened')
      await settle()
      page.run(3)
      expect([frame.inert, says('Nothing was opened'), at() === button(OPEN_FILE), chosen]).toEqual([false, true, true, []])
    }))

  test('gives the pointed universe out as a file, and says when it could not', () =>
    onPage(async (root) => {
      const given: string[] = []
      const { button, says } = menuOver(root, { giveFile: async ({ key }) => {
        given.push(key)
        throw new Error('full')
      } })
      await settle()
      button(KEPT_TOOLS.out).click()
      await settle()
      expect([given, says(FILE_FAILED)]).toEqual([['new'], true])
    }))

  test('only the last press counts: a file asked for after Continue is not overtaken by it', () =>
    onPage(async (root) => {
      const one = entry('new', 9)
      const waiting: ((state: KeptState) => void)[] = []
      const { chosen, button } = menuOver(root, { kept: [{ entry: one, read: () => new Promise((resolve) => void waiting.push(resolve)) }], openFile: () => new Promise(() => {}) })
      waiting.splice(0).forEach((answer) => answer(ready(one)))
      await settle()
      page.key('Enter')
      button(OPEN_FILE).click()
      waiting.forEach((answer) => answer(ready(one)))
      await settle()
      page.run(3)
      await settle()
      expect([waiting.length, chosen]).toEqual([1, []])
    }))

  test('the game may call for its leaving again and again; it hangs on the menu no more', () =>
    onPage(async (root) => {
      const { menu } = menuOver(root)
      const leaving = spyOn(OpenMenu.prototype, 'leave')
      let first = (): void => {}
      menu.handsOver((_, env) => void (first = env.onFirstFrame as () => void))({ kind: 'resume' } as BootPlan, { mode: 'explore' } as StartEnv)
      first()
      first()
      expect(leaving).toHaveBeenCalledTimes(1)
      leaving.mockRestore()
      await settle()
    }))

  test('a new Story does not take the picture away: the scene of the touch goes on in it, and takes all along when it ends', () =>
    onPage(async (root) => {
      const { menu, chosen, says } = menuOver(root, {}, [])
      await settle()
      root.find((node) => node.className === 'menu-card menu-mode')[0].click()
      page.run(3)
      await settle()
      expect([chosen, says(QUESTIONS.room.title)]).toEqual([[{ kind: 'new', mode: 'story' }], false])
      let begun = 0
      let touch = menu.touch
      menu.handsOver(() => {
        begun++
        touch = menu.touch
      })({ kind: 'fresh', seed: 3 } as BootPlan, { mode: 'story' } as StartEnv)
      expect(touch).not.toBeNull()
      const age = touch?.state.age ?? 0
      page.run(1)
      expect([begun, root.children.length]).toEqual([1, 1])
      expect((touch?.state.age ?? 0) - age).toBeGreaterThan(0.9)
      /* The start took it: the menu does not keep its pictures for the whole game. */
      expect(menu.touch).toBeNull()
      touch?.end()
      expect([root.children.length, page.heard.length]).toEqual([0, 0])
    }))

  test('a Story begun from the question about room has its hole, though its card showed the universe that goes', () =>
    onPage(async (root) => {
      const side = new Framebuffer(300, 200)
      stage[0].mockImplementation((...[pictures, time]: unknown[]) => (pictures as StagePicture[]).forEach(({ rect, wake, draw }) => draw(side, { cx: rect.x + rect.w / 2, cy: rect.y + rect.h / 2, w: rect.w, h: rect.h, time: time as number, wake })))
      const { menu, chosen, button } = menuOver(root, { asks: 'story' })
      await settle()
      page.run(0.3)
      button(ROOM.begin).click()
      page.run(3)
      await settle()
      expect(chosen.map((one) => one.mode)).toEqual(['story'])
      let shadow = -1
      menu.handsOver(() => {
        const { ports } = menu.touch as unknown as { ports: { scene: TouchScene } }
        shadow = ports.scene.shadow
        menu.touch?.end()
      })({ kind: 'fresh', seed: 3 } as BootPlan, { mode: 'story' } as StartEnv)
      /* The cards of the stub page are ten pixels large. */
      expect(shadow).toBeGreaterThan(0)
    }))

  test('it leaves with the first frame of the game, takes its listeners along and is let go', () =>
    onPage(async (root) => {
      const { menu, chosen } = menuOver(root)
      await settle()
      page.key('Enter')
      await settle()
      page.run(3)
      await settle()
      expect(chosen.map(({ kind }) => kind)).toEqual(['continue'])
      let first = (): void => {}
      menu.handsOver((_, env) => void (first = env.onFirstFrame as () => void))({ kind: 'resume' } as BootPlan, { mode: 'explore' } as StartEnv)
      page.run(0.5)
      expect(root.children).toHaveLength(1)
      first()
      page.run(0.5)
      await new Promise((resolve) => setTimeout(resolve, 500))
      expect([root.children.length, page.heard.length]).toEqual([0, 0])
    }))
})
