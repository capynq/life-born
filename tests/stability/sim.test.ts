import { afterEach, describe, expect, spyOn, test } from 'bun:test'
import { FaultReporter } from '../../src/app/faults'
import { WORLD } from '../../src/config'
import { SAVE_RETELL_MS } from '../../src/save/save.constants'
import { SimClient } from '../../src/worker/client'
import type { Fault, FaultInfo } from '../../src/worker/fault'
import { SimHost } from '../../src/worker/simHost'
import { Tempo } from '../../src/worker/tempo'
import { startTickLoop } from '../../src/worker/tickLoop'
import { showFaultNotice } from '../../src/ui/faultNotice'
import { StubElement, withStubDom } from '../helpers/stubDom'

const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

interface Calls {
  advance: number
  take: number
  snapshot: number
}

interface Broken {
  advance?: boolean
  take?: boolean
  send?: boolean
  news?: boolean
  snapshot?: boolean
}

function fakeHost(broken: Broken, calls: Calls): SimHost {
  let asked = true
  return {
    speed: 1,
    paceScaleNow: 1,
    tempo: new Tempo(),
    anchor: () => undefined,
    msUntilNextStep: () => 5,
    advance: () => {
      calls.advance += 1
      if (broken.advance === true) {
        throw new Error('step boom')
      }
      return false
    },
    wantsSave: () => asked,
    saveFailed: () => {
      asked = false
    },
    takeSave: () => {
      calls.take += 1
      if (broken.take === true) {
        throw new Error('save boom')
      }
      asked = false
      return { snapshot: { components: {}, featureState: {} }, host: { jetLastAt: [] }, steps: 1, time: 1, epochTime: 1, worldYear: 0 }
    },
    drainNews: () => {
      if (broken.news === true) {
        throw new Error('news boom')
      }
      return { events: [], records: [] }
    },
    snapshot: () => {
      calls.snapshot += 1
      if (broken.snapshot === true) {
        throw new Error('frame boom')
      }
      return {}
    },
  } as unknown as SimHost
}

async function run(broken: Broken): Promise<{ calls: Calls; faults: FaultInfo[]; saves: number }> {
  const calls = { advance: 0, take: 0, snapshot: 0 }
  const faults: FaultInfo[] = []
  let saves = 0
  const loop = startTickLoop(
    fakeHost(broken, calls),
    () => undefined,
    () => {
      if (broken.send === true) {
        throw new Error('save boom')
      }
      saves += 1
    },
    (info) => faults.push(info),
  )
  await wait(90)
  loop.stop()
  return { calls, faults, saves }
}

describe('the sim tick loop', () => {
  test('a save that cannot be sent is reported, is not tried again at once, and the sim goes on', async () => {
    const { calls, faults, saves } = await run({ send: true })
    expect(faults[0]).toMatchObject({ message: 'save boom', kind: 'save' })
    expect(calls.take).toBe(1)
    expect(calls.advance).toBeGreaterThan(2)
    expect(saves).toBe(0)
  })

  test('a throw while the save is taken stops the sim: taking it changes the universe', async () => {
    const { calls, faults, saves } = await run({ take: true })
    expect(faults).toHaveLength(1)
    expect(faults[0]).toMatchObject({ message: 'save boom', kind: 'step' })
    expect(calls.take).toBe(1)
    expect(calls.advance).toBe(1)
    expect(saves).toBe(0)
  })

  test('a throw while the events leave their queue stops the sim too', async () => {
    const { calls, faults } = await run({ news: true })
    expect(faults).toHaveLength(1)
    expect(faults[0]).toMatchObject({ message: 'news boom', kind: 'step' })
    expect(calls.advance).toBe(1)
  })

  test('a frame that throws is reported and the sim goes on', async () => {
    const { calls, faults } = await run({ snapshot: true })
    expect(faults[0]).toMatchObject({ message: 'frame boom', kind: 'frame' })
    expect(calls.advance).toBeGreaterThan(2)
    expect(calls.snapshot).toBeLessThan(20)
  })

  test('a step that throws stops the sim and nothing is saved from the broken state', async () => {
    const { calls, faults, saves } = await run({ advance: true })
    expect(faults).toHaveLength(1)
    expect(faults[0]).toMatchObject({ message: 'step boom', kind: 'step' })
    expect(calls.advance).toBe(1)
    expect(calls.take).toBe(0)
    expect(saves).toBe(0)
  })

  test('a failed save drops the request', () => {
    const host = new SimHost({ seed: 1 })
    host.handle({ type: 'save' })
    host.saveFailed(1000)
    expect(host.saveRequested).toBe(false)
  })

  test('a failed autosave is due again although nothing has moved since', () => {
    const host = new SimHost({ seed: 1, autosaveMs: 300 })
    spyOn(host, 'saveEligible').mockImplementation(() => true)
    host.advance(1000)
    expect(host.wantsSave(10_000)).toBe(true)
    host.takeSave(10_000)
    host.saveFailed(10_000)
    expect(host.wantsSave(10_100)).toBe(false)
    expect(host.wantsSave(20_000)).toBe(true)
  })
})

const world = { ...WORLD }

describe('a command that throws', () => {
  /* A worker opened here sets the size of the world for the whole process. */
  afterEach(() => {
    Object.assign(WORLD, world)
  })

  test('reaches onFault as a command fault and is not thrown at the sender', async () => {
    const handle = spyOn(SimHost.prototype, 'handle').mockImplementation(() => {
      throw new Error('command boom')
    })
    const client = SimClient.create(1, { inline: true })
    const got: Fault[] = []
    client.onFault = (fault) => got.push(fault)
    try {
      expect(() => client.setSpeed(2)).not.toThrow()
      await wait(20)
      expect(got[0]).toMatchObject({ where: 'sim', message: 'command boom', kind: 'command' })
    } finally {
      client.dispose()
      handle.mockRestore()
    }
  })

  test('in the worker it is posted as a command fault', async () => {
    const posted: unknown[] = []
    const scope = { postMessage: (message: unknown) => posted.push(message), onmessage: null as ((event: { data: unknown }) => void) | null }
    const held = Object.getOwnPropertyDescriptor(globalThis, 'self')
    Object.defineProperty(globalThis, 'self', { value: scope, configurable: true, writable: true })
    const advance = spyOn(SimHost.prototype, 'advance').mockImplementation(() => {
      throw new Error('no loop in this test')
    })
    const handle = spyOn(SimHost.prototype, 'handle').mockImplementation(() => {
      throw new Error('command boom')
    })
    try {
      /* The query gives this file its own copy of the module: another test file may have loaded it already. */
      const worker = '../../src/worker/sim.worker?commands'
      await import(worker)
      expect(() => scope.onmessage?.({ data: { type: 'setSpeed', speed: 2 } })).not.toThrow()
      scope.onmessage?.({ data: { type: 'init', seed: 1, world: { scale: 1, voidContrast: 1 }, threads: 0 } })
      scope.onmessage?.({ data: { type: 'setSpeed', speed: 3 } })
      await wait(30)
      const kinds = posted.filter((message) => (message as { type: string }).type === 'fault').map((message) => (message as { kind: string }).kind)
      expect(kinds.filter((kind) => kind === 'command')).toHaveLength(2)
      expect(posted.some((message) => (message as { type: string }).type === 'ready')).toBe(true)
    } finally {
      advance.mockRestore()
      handle.mockRestore()
      if (held !== undefined) {
        Object.defineProperty(globalThis, 'self', held)
      }
    }
  })
})

describe('telling sim faults', () => {
  const errors = (): ReturnType<typeof spyOn> => spyOn(console, 'error').mockImplementation(() => undefined)
  let spy: ReturnType<typeof spyOn> | null = null

  afterEach(() => {
    spy?.mockRestore()
    spy = null
  })

  test('a save that keeps failing is told again after a while', () => {
    spy = errors()
    let now = 0
    const shown: Fault[] = []
    const reporter = new FaultReporter(
      (fault) => shown.push(fault),
      () => now,
    )
    const fault: Fault = { where: 'sim', kind: 'save', message: 'x', stack: '' }
    reporter.report(fault)
    now = SAVE_RETELL_MS - 1
    reporter.report(fault)
    expect(shown).toHaveLength(1)
    now = SAVE_RETELL_MS
    reporter.report(fault)
    expect(shown).toHaveLength(2)
  })

  test('a stopped sim is told even when the same words were told of a command', () => {
    spy = errors()
    const shown: Fault[] = []
    const reporter = new FaultReporter((fault) => shown.push(fault))
    reporter.report({ where: 'sim', kind: 'command', message: 'x', stack: '' })
    reporter.report({ where: 'sim', kind: 'step', message: 'x', stack: '' })
    expect(shown).toHaveLength(2)
  })

  test('the notice that the sim stopped is not replaced by a lesser one', () => {
    withStubDom((root) => {
      const page = (globalThis as unknown as { document: { querySelector: (selector: string) => unknown; getElementById: (id: string) => unknown } }).document
      page.getElementById = () => root
      page.querySelector = () => root.find((node) => node.className.includes('fault-notice'))[0] ?? null
      const titles = (): string[] => root.find((node: StubElement) => node.className === 'title').map((node) => node.textContent)
      showFaultNotice({ where: 'sim', message: 'a', stack: '' })
      showFaultNotice({ where: 'sim', kind: 'command', message: 'b', stack: '' })
      showFaultNotice({ where: 'page', message: 'c', stack: '' })
      expect(titles()).toEqual(['The simulation stopped'])
    })
  })
})
