import { afterEach, describe, expect, spyOn, test } from 'bun:test'
import { FaultReporter } from '../src/app/faults'
import { FrameLoop, type FramePorts } from '../src/app/loop'
import { describeFault, type Fault } from '../src/worker/fault'
import { SimClient } from '../src/worker/client'
import type { FromWorker } from '../src/worker/protocol'
import { startTickLoop } from '../src/worker/tickLoop'
import type { SimHost } from '../src/worker/simHost'
import { Tempo } from '../src/worker/tempo'

const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

function fakeHost(advance: () => boolean): SimHost {
  return {
    speed: 1,
    paceScaleNow: 1,
    tempo: new Tempo(),
    anchor: () => undefined,
    advance: () => advance(),
    wantsSave: () => false,
    drainNews: () => ({ events: [], records: [] }),
    snapshot: () => ({}),
    msUntilNextStep: () => 1000,
  } as unknown as SimHost
}

describe('sim tick loop faults', () => {
  test('a throwing step posts one fault and the pump stops', async () => {
    let calls = 0
    const faults: { message: string; stack: string }[] = []
    const loop = startTickLoop(
      fakeHost(() => {
        calls += 1
        throw new Error('sim boom')
      }),
      () => undefined,
      undefined,
      (info) => faults.push(info),
    )
    await wait(40)
    expect(calls).toBe(1)
    expect(faults).toHaveLength(1)
    expect(faults[0]?.message).toBe('sim boom')
    expect(faults[0]?.stack).toContain('sim boom')
    await wait(40)
    expect(calls).toBe(1)
    loop.stop()
  })

  test('a healthy host keeps pumping and reports nothing', async () => {
    let calls = 0
    const faults: unknown[] = []
    const loop = startTickLoop(
      fakeHost(() => {
        calls += 1
        return false
      }),
      () => undefined,
      undefined,
      (info) => faults.push(info),
    )
    await wait(60)
    loop.stop()
    expect(calls).toBeGreaterThan(1)
    expect(faults).toEqual([])
  })
})

describe('page frame loop faults', () => {
  const savedRaf = (globalThis as { requestAnimationFrame?: unknown }).requestAnimationFrame
  let frames: (() => void)[] = []
  let errors: ReturnType<typeof spyOn> | null = null

  afterEach(() => {
    ;(globalThis as { requestAnimationFrame?: unknown }).requestAnimationFrame = savedRaf
    errors?.mockRestore()
    errors = null
  })

  test('a throwing phase still re-arms the frame and is reported once per message', () => {
    frames = []
    ;(globalThis as { requestAnimationFrame?: unknown }).requestAnimationFrame = (cb: () => void) => {
      frames.push(cb)
      return frames.length
    }
    errors = spyOn(console, 'error').mockImplementation(() => undefined)
    const shown: Fault[] = []
    const reporter = new FaultReporter((fault) => shown.push(fault))
    let message = 'phase A broke'
    const ports = {
      now: () => 0,
      client: { command: () => undefined },
      bangFx: {
        poll: () => {
          throw new Error(message)
        },
      },
    } as unknown as FramePorts
    const loop = new FrameLoop(ports, (fault) => reporter.report(fault))
    loop.start()

    const runFrame = (): void => {
      const next = frames.shift()
      expect(next).toBeDefined()
      next?.()
      expect(frames).toHaveLength(1)
    }

    /* The stub ports break other steps of the tick too; each step fails alone and tells its own. */
    const thrown = (): Fault[] => shown.filter((fault) => fault.message.endsWith('broke'))
    runFrame()
    const firstTick = shown.length
    runFrame()
    expect(thrown()).toHaveLength(1)
    expect(thrown()[0]).toMatchObject({ where: 'page', message: 'phase A broke' })
    expect(shown).toHaveLength(firstTick)
    expect(errors.mock.calls).toHaveLength(firstTick)

    message = 'phase B broke'
    runFrame()
    expect(thrown()).toHaveLength(2)
    expect(thrown()[1]?.message).toBe('phase B broke')
  })
})

describe('fault reporting', () => {
  test('describeFault reads an error or any thrown value', () => {
    const error = new Error('bad')
    expect(describeFault(error)).toEqual({ message: 'bad', stack: error.stack ?? '' })
    expect(describeFault('plain')).toEqual({ message: 'plain', stack: '' })
  })

  test('the reporter shows a fault once per where and message', () => {
    const errors = spyOn(console, 'error').mockImplementation(() => undefined)
    const shown: Fault[] = []
    const reporter = new FaultReporter((fault) => shown.push(fault))
    reporter.report({ where: 'sim', message: 'x', stack: '' })
    reporter.report({ where: 'sim', message: 'x', stack: '' })
    reporter.report({ where: 'page', message: 'x', stack: '' })
    expect(shown.map((fault) => fault.where)).toEqual(['sim', 'page'])
    expect(errors.mock.calls).toHaveLength(2)
    errors.mockRestore()
  })

  test('the client forwards a worker fault message to onFault', () => {
    const inbox: ((message: FromWorker) => void)[] = []
    const client = new SimClient(1, (onMessage) => {
      inbox.push(onMessage)
      return { send: () => undefined, dispose: () => undefined }
    })
    const got: unknown[] = []
    client.onFault = (fault) => got.push(fault)
    for (const deliver of inbox) {
      deliver({ type: 'fault', where: 'sim', message: 'boom', stack: 'stack text' })
    }
    expect(got).toEqual([{ where: 'sim', message: 'boom', stack: 'stack text' }])
    client.dispose()
  })
})
