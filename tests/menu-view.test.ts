import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import type { GameMode } from '../src/save/boot'
import type { SaveIndexEntry } from '../src/save/format'
import { YEARS_PER_GAME_SECOND } from '../src/systems/star'
import { EXPLORE_CARD, KEPT_CARD, KEPT_TOOLS, QUESTIONS, ROOM, SHUT_LINES, SIGN_TIPS, STORY_CARD } from '../src/ui/menu/menu.constants'
import type { MenuFace, MenuSpot } from '../src/ui/menu/menu.types'
import { StartMenuView } from '../src/ui/menu/startMenuView'
import { StubElement, withStubDom } from './helpers/stubDom'

const globals = globalThis as unknown as Record<string, unknown>
const entry = (years: number): SaveIndexEntry => ({ savedAt: years, summary: { epochTime: years / YEARS_PER_GAME_SECOND, stars: 1200, galaxies: 3 } }) as SaveIndexEntry
const face = (change: Partial<MenuFace>): MenuFace => ({ spot: 'explore', question: null, shut: false, chosen: false, states: [null, null, null], ...change })

function menuOf(root: StubElement, ages: readonly number[], page: object = { addEventListener: () => {} }, open: readonly GameMode[] = ['explore']) {
  Object.assign(document, page)
  const heard: [string, MenuSpot][] = []
  const view = new StartMenuView(root as unknown as HTMLElement, { kept: ages.map(entry), isOpen: (mode) => open.includes(mode) }, { point: (spot) => heard.push(['point', spot]), press: (spot) => heard.push(['press', spot]) })
  const card = (title: string): StubElement => root.find((node) => node.tag === 'button' && node.children.some((child) => child.textContent === title))[0]
  const tool = (label: string): StubElement => root.find((node) => node.getAttribute('aria-label') === label)[0]
  const says = (text: string): boolean => root.find((node) => node.textContent === text).length > 0
  return { view, heard, card, tool, says }
}

describe('the start menu on the page', () => {
  beforeAll(() => void (globals.window = { addEventListener: () => {} }))
  afterAll(() => void delete globals.window)

  test('two cards without a save; Story says it is not ready and Explore reports its press', () =>
    withStubDom((root) => {
      const { heard, card, says } = menuOf(root, [])
      expect([says(STORY_CARD.shut), says(STORY_CARD.line)]).toEqual([true, false])
      expect(card(STORY_CARD.title).getAttribute('aria-disabled')).toBe('true')
      expect(card(KEPT_CARD.title)).toBeUndefined()
      card(EXPLORE_CARD.title).click()
      expect(heard).toEqual([['press', 'explore']])
    }))

  test('both cards say what they are before either is chosen', () =>
    withStubDom((root) => {
      const { says } = menuOf(root, [], undefined, ['story', 'explore'])
      expect([says(STORY_CARD.line), says(EXPLORE_CARD.line), says(STORY_CARD.shut)]).toEqual([true, true, false])
    }))

  test('a kept universe shows its age and, once read, its peoples', () =>
    withStubDom((root) => {
      const { view, says } = menuOf(root, [1.7e10])
      expect(says('17 billion years')).toBe(true)
      expect(says('68')).toBe(false)
      view.tell(0, { peoples: 68, pace: null })
      expect(says('68')).toBe(true)
    }))

  test('a screen reader hears what each count of a kept universe means, and what would be lost', () =>
    withStubDom((root) => {
      const { view, card } = menuOf(root, [1.7e10])
      const spoken = (node: StubElement): string => node.textContent + node.children.map(spoken).join('')
      for (const pace of ['pause', 'slower'] as const) {
        view.tell(0, { peoples: 68, pace })
        expect(spoken(card(KEPT_CARD.title))).toBe(`${KEPT_CARD.title}${SIGN_TIPS.age} 17 billion years${SIGN_TIPS.galaxies} 3${SIGN_TIPS.peoples} 68${SIGN_TIPS[pace]} `)
      }
      view.show(face({ question: { kind: 'room', mode: 'explore', place: 0 }, spot: 'back' }))
      const [dialog] = root.find((node) => node.getAttribute('role') === 'alertdialog')
      const [line] = root.find((node) => (node as unknown as { id?: string }).id === dialog.getAttribute('aria-describedby'))
      expect(line.textContent).toBe(QUESTIONS.room.line('17 billion years'))
    }))

  test('a save of another version says so', () =>
    withStubDom((root) => {
      const { view, card, says } = menuOf(root, [1.7e10])
      view.show(face({ states: ['otherVersion'] }))
      expect(says(SHUT_LINES.otherVersion)).toBe(true)
      expect(card(KEPT_CARD.title).getAttribute('aria-disabled')).toBe('true')
    }))

  test('the question names the age of the one that would go, stands on Back, and shuts every other card', () =>
    withStubDom((root) => {
      const { view, card, says } = menuOf(root, [1.7e10, 1.7e9, 6.7e9])
      view.show(face({ question: { kind: 'room', mode: 'explore', place: 1 }, spot: 'back' }))
      expect(says(QUESTIONS.room.line('1.7 billion years'))).toBe(true)
      expect((document.activeElement as unknown as StubElement).textContent).toBe(ROOM.back)
      expect(card(EXPLORE_CARD.title).hidden).toBe(true)
      const inert = (node: StubElement | null): boolean => (node as unknown as { inert: boolean }).inert
      expect([card(STORY_CARD.title), root.find((node) => node.className === 'menu-kept')[0], root.find((node) => node.className === 'menu-head')[0]].map(inert)).toEqual([true, true, true])
      const going = root.find((node) => node.className.includes('menu-kept-card') && node.classList.contains('is-going'))
      expect(going).toHaveLength(1)
    }))
  test('a kept universe has two small keys while it is pointed at, also when it would not open', () =>
    withStubDom((root) => {
      const { view, heard, tool, says } = menuOf(root, [1.7e10])
      const keys = tool(KEPT_TOOLS.out).parentElement as StubElement
      view.show(face({ states: ['ready'] }))
      expect(keys.hidden).toBe(true)
      view.show(face({ states: ['refused'], spot: 0 }))
      expect([keys.hidden, says(SHUT_LINES.refused)]).toEqual([false, true])
      tool(KEPT_TOOLS.out).click()
      tool(KEPT_TOOLS.again).click()
      expect(heard.filter(([kind]) => kind === 'press')).toEqual([['press', 'out:0'], ['press', 'again:0']])
      view.show(face({ states: ['unreadable'], spot: 0 }))
      expect(keys.hidden).toBe(true)
    }))

  test('the tips stop listening on the page when the menu goes', () =>
    withStubDom((root) => {
      const signals: (AbortSignal | undefined)[] = []
      const listen = { addEventListener: (_: string, __: unknown, options?: { signal?: AbortSignal }) => void signals.push(options?.signal) }
      globals.window = listen
      const { view } = menuOf(root, [], listen)
      expect(signals.length).toBeGreaterThan(2)
      expect(signals.some((signal) => signal?.aborted !== false)).toBe(false)
      view.remove()
      expect(signals.every((signal) => signal?.aborted === true)).toBe(true)
    }))
})
