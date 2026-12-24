import { describe, expect, test } from 'bun:test'
import { watchCanvasLoss, watchPageFaults } from '../../src/app/faults'
import type { Fault } from '../../src/worker/fault'

const ORIGIN = ['http:', '', 'game'].join('/')
const ourError = (message: string): Error => Object.assign(new Error(message), { stack: `Error: ${message}\n    at handler (${ORIGIN}/src/app/input.ts:1:1)` })

function watched(): { shown: Fault[]; error: (thrown: unknown) => void; rejected: (reason: unknown) => void } {
  const target = new EventTarget()
  const shown: Fault[] = []
  watchPageFaults(target, (fault) => shown.push(fault), ORIGIN)
  const fire = (type: string, fields: object): void => {
    target.dispatchEvent(Object.assign(new Event(type), fields))
  }
  return { shown, error: (thrown) => fire('error', { error: thrown }), rejected: (reason) => fire('unhandledrejection', { reason }) }
}

describe('faults outside the frame loop', () => {
  test('an uncaught error and a rejection nobody waits for are reported as page faults', () => {
    const page = watched()
    page.error(ourError('handler broke'))
    page.rejected(ourError('promise broke'))
    expect(page.shown.map((fault) => [fault.where, fault.message])).toEqual([
      ['page', 'handler broke'],
      ['page', 'promise broke'],
    ])
  })

  test('notices that are not the game breaking are left alone', () => {
    const page = watched()
    /* A resize observer that could not keep up fires an error event with nothing thrown. */
    page.error(null)
    const extension = new Error('not ours')
    extension.stack = `Error: not ours\n    at chrome-extension:abcdef/inject.js:1:1\n    at ${ORIGIN}/src/main.ts:1:1`
    page.error(extension)
    page.rejected(new DOMException('stopped', 'AbortError'))
    page.rejected(undefined)
    expect(page.shown).toEqual([])
  })

  test('what has no stack in the game own files is another program: a string, an object, a foreign error', () => {
    const page = watched()
    page.rejected('plain words')
    page.rejected({ code: 4001, message: 'User rejected the request.' })
    const foreign = new Error('elsewhere')
    foreign.stack = 'Error: elsewhere\n    at <anonymous>:1:1'
    page.rejected(foreign)
    expect(page.shown).toEqual([])
  })

  test('a fault that repeats is told once, and changing words only a few times', () => {
    const page = watched()
    for (let i = 0; i < 30; i++) {
      page.error(ourError('same'))
      page.error(ourError(`row ${i}`))
    }
    expect(page.shown).toHaveLength(3)
  })
})

interface Canvas extends EventTarget {
  isConnected: boolean
}

function canvases(): { shown: Fault[]; down: Fault[]; page: EventTarget & { hidden: boolean }; canvas: () => Canvas; fire: (canvas: Canvas, type: string) => Event; wait: () => void; due: Array<() => void> } {
  const page = Object.assign(new EventTarget(), { hidden: false })
  const shown: Fault[] = []
  const down: Fault[] = []
  const due: Array<() => void> = []
  /* The capture listeners of the page hear a canvas event with the canvas as its target. */
  const listeners = new Map<string, (event: unknown) => void>()
  const root = Object.assign(page, { addEventListener: (type: string, act: (event: unknown) => void) => listeners.set(type, act) })
  watchCanvasLoss(
    root as unknown as EventTarget,
    (fault) => shown.push(fault),
    (work) => due.push(work),
    (fault) => down.push(fault),
  )
  const canvas = (): Canvas => Object.assign(new EventTarget(), { isConnected: true })
  const fire = (target: Canvas, type: string): Event => {
    const event = new Event(type, { cancelable: true })
    Object.defineProperty(event, 'target', { value: target })
    listeners.get(type)?.(event)
    return event
  }
  return { shown, down, page: root, canvas, fire, due, wait: () => due.splice(0).forEach((work) => work()) }
}

describe('a lost canvas', () => {
  test('a picture the browser brings back is not reported, and the restore is never cancelled', () => {
    const page = canvases()
    const map = page.canvas()
    const lost = page.fire(map, 'contextlost')
    expect(lost.defaultPrevented).toBe(false)
    page.fire(map, 'contextrestored')
    page.wait()
    expect(page.shown).toEqual([])
    expect(page.down).toEqual([])
  })

  test('a picture that does not come back is reported as a page fault', () => {
    const page = canvases()
    page.fire(page.canvas(), 'contextlost')
    expect(page.shown).toEqual([])
    page.wait()
    expect(page.shown.map((fault) => [fault.where, fault.kind])).toEqual([['page', 'canvas']])
  })

  test('each loss has its own grace: an earlier timer says nothing of a later loss', () => {
    const page = canvases()
    const map = page.canvas()
    page.fire(map, 'contextlost')
    const first = page.due.splice(0)
    page.fire(map, 'contextrestored')
    page.fire(map, 'contextlost')
    first.forEach((work) => work())
    expect(page.shown).toEqual([])
    page.wait()
    expect(page.shown).toHaveLength(1)
  })

  test('a canvas taken out of the page raises nothing', () => {
    const page = canvases()
    const map = page.canvas()
    page.fire(map, 'contextlost')
    map.isConnected = false
    page.wait()
    expect(page.shown).toEqual([])
  })

  test('a canvas lost in a hidden tab raises nothing, and has its grace again when the tab is shown', () => {
    const page = canvases()
    const map = page.canvas()
    page.page.hidden = true
    page.fire(map, 'contextlost')
    page.wait()
    expect(page.shown).toEqual([])
    page.page.hidden = false
    page.fire(map, 'visibilitychange')
    expect(page.shown).toEqual([])
    page.wait()
    expect(page.shown).toHaveLength(1)
  })

  test('a late restore takes the notice down, once every reported canvas is back', () => {
    const page = canvases()
    const map = page.canvas()
    const strip = page.canvas()
    page.fire(map, 'contextlost')
    page.fire(strip, 'contextlost')
    page.wait()
    page.fire(map, 'contextrestored')
    expect(page.down).toEqual([])
    page.fire(strip, 'contextrestored')
    expect(page.down).toHaveLength(1)
  })
})
