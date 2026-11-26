import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { FeedWiring } from '../src/app/feedWiring'
import { OnceKeys } from '../src/ui/onceKeys'
import { say } from '../src/ui/messages'
import type { FeedWorld } from '../src/ui/feedTypes'

function stub(): unknown {
  const node: unknown = new Proxy(function () {}, {
    get: (_t, key) => (key === 'dataset' ? {} : key === 'style' ? { removeProperty() {}, setProperty() {} } : key === 'classList' ? { add() {}, remove() {}, toggle() {}, contains: () => false } : key === 'children' || key === 'childNodes' ? [] : key === Symbol.toPrimitive ? () => '' : node),
    set: () => true,
    apply: () => node,
  })
  return node
}

describe('FeedWiring holds toasts while the codex Story tab is open (LB-19)', () => {
  const savedWindow = (globalThis as { window?: unknown }).window
  const savedDocument = (globalThis as { document?: unknown }).document
  beforeAll(() => {
    Object.assign(globalThis, { window: { addEventListener() {}, setTimeout, clearTimeout, matchMedia: () => ({ matches: true, addEventListener() {} }) }, document: { createElement: stub, createElementNS: stub, createTextNode: stub } })
  })
  afterAll(() => {
    Object.assign(globalThis, { window: savedWindow, document: savedDocument })
  })

  test('a first toast waits for the Story tab to close, then shows', () => {
    const shown: string[] = []
    const store = { get: () => null, set: () => undefined }
    const world = { now: () => 0, systemHabitable: () => false, bodyAt: () => undefined } as unknown as FeedWorld
    const wiring = new FeedWiring({
      ui: stub() as HTMLElement,
      storage: store,
      onces: new OnceKeys(),
      display: { push: (m) => shown.push(...m) },
      world,
      port: { quiet: () => false, speed: () => 1, focus: () => undefined, flushStories: () => undefined },
      isBookmarked: () => false,
    })
    let story = true
    wiring.watchStory(() => story)
    wiring.toasts.push([say('firstNova')])
    expect(shown).toEqual([])
    story = false
    wiring.toasts.push([])
    expect(shown).toEqual([say('firstNova').text])
  })
})
