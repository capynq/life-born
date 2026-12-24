import { afterEach, describe, expect, spyOn, test } from 'bun:test'
import { FaultReporter } from '../../src/app/faults'
import { showFaultNotice, takeDownFaultNotice } from '../../src/ui/faultNotice'
import { SimClient } from '../../src/worker/client'
import type { Fault, FaultKind } from '../../src/worker/fault'
import { StubElement, withStubDom } from '../helpers/stubDom'

let errors: ReturnType<typeof spyOn> | null = null

afterEach(() => {
  errors?.mockRestore()
  errors = null
})

function reporter(): { shown: Fault[]; dismiss: () => void; report: (kind: FaultKind, message: string) => void } {
  errors = spyOn(console, 'error').mockImplementation(() => undefined)
  const shown: Fault[] = []
  let close: () => void = () => undefined
  const faults = new FaultReporter((fault, dismissed) => {
    shown.push(fault)
    close = dismissed
  })
  return { shown, dismiss: () => close(), report: (kind, message) => faults.report({ where: 'sim', kind, message, stack: '' }) }
}

describe('a sim fault that comes back with new words every frame', () => {
  for (const kind of ['frame', 'command', 'uncaught', 'message'] as const) {
    test(`${kind} is told only a few times`, () => {
      const page = reporter()
      for (let i = 0; i < 600; i++) {
        page.report(kind, `row ${i}`)
      }
      expect(page.shown).toHaveLength(3)
      expect(errors?.mock.calls).toHaveLength(3)
    })
  }

  test('the cap is for each kind, and a stopped sim is told past it', () => {
    const page = reporter()
    for (let i = 0; i < 10; i++) {
      page.report('frame', `row ${i}`)
      page.report('command', `row ${i}`)
    }
    page.report('step', 'stopped')
    expect(page.shown).toHaveLength(7)
  })

  test('once dismissed, that kind stays away and another kind is still told', () => {
    const page = reporter()
    page.report('frame', 'one')
    page.dismiss()
    page.report('frame', 'two')
    expect(page.shown).toHaveLength(1)
    page.report('command', 'three')
    expect(page.shown).toHaveLength(2)
  })

  test('a save that fails with new words each time is told once until its time comes round', () => {
    const page = reporter()
    for (let i = 0; i < 100; i++) {
      page.report('save', `attempt ${i}`)
    }
    expect(page.shown).toHaveLength(1)
  })
})

function onPage(run: (root: StubElement) => void): void {
  withStubDom((root) => {
    const page = (globalThis as unknown as { document: { querySelector: (selector: string) => unknown; getElementById: (id: string) => unknown } }).document
    page.getElementById = () => root
    page.querySelector = () => root.find((node) => node.className.includes('fault-notice'))[0] ?? null
    run(root)
  })
}

const titles = (root: StubElement): string[] => root.find((node) => node.className === 'title').map((node) => node.textContent)

describe('the notice', () => {
  test('tells the reporter when the player dismisses it', () => {
    onPage((root) => {
      let dismissed = 0
      showFaultNotice({ where: 'sim', kind: 'frame', message: 'a', stack: '' }, () => dismissed++)
      root.find((node) => node.textContent === 'Dismiss')[0]?.fire('click')
      expect(dismissed).toBe(1)
      expect(titles(root)).toEqual([])
    })
  })

  test('of a sim that did not start stays up and cannot be dismissed', () => {
    onPage((root) => {
      showFaultNotice({ where: 'sim', kind: 'start', message: 'a', stack: '' })
      showFaultNotice({ where: 'sim', kind: 'uncaught', message: 'b', stack: '' })
      expect(titles(root)).toEqual(['The simulation did not start'])
      expect(root.find((node) => node.textContent === 'Dismiss')).toHaveLength(0)
    })
  })

  test('is taken down only by the words it shows', () => {
    onPage((root) => {
      showFaultNotice({ where: 'page', kind: 'canvas', message: 'lost', stack: '' })
      takeDownFaultNotice('something else')
      expect(titles(root)).toHaveLength(1)
      takeDownFaultNotice('lost')
      expect(titles(root)).toHaveLength(0)
    })
  })
})

class FakeWorker {
  static last: FakeWorker
  onmessage: ((event: { data: unknown }) => void) | null = null
  onerror: ((event: { message: string }) => void) | null = null
  onmessageerror: (() => void) | null = null

  constructor() {
    FakeWorker.last = this
  }

  postMessage(): void {}
  terminate(): void {}
}

describe('a worker that raises an error of its own', () => {
  test('before its first word it did not start; later it goes on; an unread message is its own kind', () => {
    const scope = globalThis as unknown as { Worker?: unknown }
    const held = scope.Worker
    scope.Worker = FakeWorker
    try {
      const client = SimClient.create(1)
      const got: Fault[] = []
      client.onFault = (fault) => got.push(fault)
      FakeWorker.last.onerror?.({ message: '' })
      FakeWorker.last.onmessage?.({ data: { type: 'ready', seed: 1, resumed: false } })
      FakeWorker.last.onerror?.({ message: 'boom' })
      FakeWorker.last.onmessageerror?.()
      expect(got.map((fault) => fault.kind)).toEqual(['start', 'uncaught', 'message'])
      expect(got.every((fault) => fault.where === 'sim' && fault.message !== '')).toBe(true)
      client.dispose()
    } finally {
      scope.Worker = held
    }
  })
})
