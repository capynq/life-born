import { afterEach, describe, expect, spyOn, test } from 'bun:test'
import { FrameLoop, type FramePorts } from '../../src/app/loop'
import { CameraPhase } from '../../src/app/phases/cameraPhase'
import { CardPhase } from '../../src/app/phases/cardPhase'
import { CensusPhase } from '../../src/app/phases/censusPhase'
import { DirectorPhase } from '../../src/app/phases/directorPhase'
import { DrawPhase } from '../../src/app/phases/drawPhase'
import { EventsPhase } from '../../src/app/phases/eventsPhase'
import { GalaxyPhase } from '../../src/app/phases/galaxyPhase'
import { HoverPhase } from '../../src/app/phases/hoverPhase'
import { HudPhase } from '../../src/app/phases/hudPhase'
import { SelectionPhase } from '../../src/app/phases/selectionPhase'
import { ViewPhase } from '../../src/app/phases/viewPhase'
import type { TickContext } from '../../src/app/tickContext'
import type { Fault } from '../../src/worker/fault'

const PHASES: [object, string[]][] = [
  [EventsPhase.prototype, ['pollBang', 'applyPendingSelect', 'drainFeed', 'playEvents', 'noteFeedRecords']],
  [GalaxyPhase.prototype, ['watch']],
  [ViewPhase.prototype, ['build', 'settle', 'release']],
  [CensusPhase.prototype, ['take', 'systems']],
  [SelectionPhase.prototype, ['resolve', 'observe']],
  [CameraPhase.prototype, ['syncZoom', 'step']],
  [CardPhase.prototype, ['show']],
  [HoverPhase.prototype, ['sample', 'hover', 'noFrame']],
  [DrawPhase.prototype, ['steer', 'compose', 'mark', 'draw', 'labels', 'present']],
  [HudPhase.prototype, ['update', 'after']],
  [DirectorPhase.prototype, ['step']],
]

const savedRaf = (globalThis as { requestAnimationFrame?: unknown }).requestAnimationFrame
const spies: { mockRestore(): void }[] = []

afterEach(() => {
  ;(globalThis as { requestAnimationFrame?: unknown }).requestAnimationFrame = savedRaf
  spies.splice(0).forEach((spy) => spy.mockRestore())
})

interface Run {
  ran: string[]
  shown: Fault[]
  feedBatches: unknown[]
  tick(): void
}

function loopWhere(broken: Record<string, () => never>): Run {
  const ran: string[] = []
  const shown: Fault[] = []
  const feedBatches: unknown[] = []
  const frames: (() => void)[] = []
  ;(globalThis as { requestAnimationFrame?: unknown }).requestAnimationFrame = (callback: () => void) => frames.push(callback)
  for (const [prototype, methods] of PHASES) {
    for (const method of methods) {
      const spy = spyOn(prototype as Record<string, () => void>, method)
      spy.mockImplementation((...args: unknown[]) => {
        const c = args[0] as TickContext
        const name = `${prototype.constructor.name}.${method}`
        broken[name]?.()
        ran.push(name)
        if (name === 'GalaxyPhase.watch') {
          c.frame = {} as TickContext['frame']
        }
        if (name === 'ViewPhase.build') {
          c.view = { count: 0 } as TickContext['view']
        }
        if (name === 'EventsPhase.drainFeed' && c.feedBatch.length === 0) {
          c.feedBatch = [{}] as unknown as TickContext['feedBatch']
        }
        if (name === 'EventsPhase.noteFeedRecords') {
          feedBatches.push(c.feedBatch)
        }
      })
      spies.push(spy)
    }
  }
  const loop = new FrameLoop({ now: () => 0 } as unknown as FramePorts, (fault) => shown.push(fault))
  loop.start()
  return {
    ran,
    shown,
    feedBatches,
    tick: () => {
      ran.length = 0
      frames.shift()?.()
    },
  }
}

const fail = (message: () => string) => (): never => {
  throw new Error(message())
}

/* docs/frame-order.md: the order is a contract, each step reads what an earlier one of the same tick wrote. */
const CLEAN_TICK = [
  'EventsPhase.pollBang',
  'EventsPhase.applyPendingSelect',
  'EventsPhase.drainFeed',
  'EventsPhase.playEvents',
  'EventsPhase.noteFeedRecords',
  'GalaxyPhase.watch',
  'ViewPhase.build',
  'ViewPhase.settle',
  'ViewPhase.release',
  'CensusPhase.take',
  'CensusPhase.systems',
  'SelectionPhase.resolve',
  'CameraPhase.syncZoom',
  'CameraPhase.step',
  'SelectionPhase.observe',
  'CardPhase.show',
  'HoverPhase.sample',
  'HoverPhase.hover',
  'DrawPhase.steer',
  'DrawPhase.compose',
  'DrawPhase.mark',
  'DrawPhase.draw',
  'DrawPhase.labels',
  'DrawPhase.present',
  'HudPhase.update',
  'HudPhase.after',
  'DirectorPhase.step',
]

describe('a clean tick', () => {
  test('runs every step once, in the order of the contract', () => {
    const run = loopWhere({})
    run.tick()
    expect(run.ran).toEqual(CLEAN_TICK)
    expect(run.shown).toEqual([])
  })
})

describe('one phase of the frame fails alone', () => {
  test('a picture that was not composed is not drawn: the last one stays on screen', () => {
    const run = loopWhere({ 'DrawPhase.compose': fail(() => 'compose broke') })
    run.tick()
    for (const step of ['DrawPhase.draw', 'DrawPhase.labels', 'DrawPhase.present']) {
      expect(run.ran).not.toContain(step)
    }
    expect(run.ran).toContain('HudPhase.update')
    expect(run.ran).toContain('DirectorPhase.step')
  })

  test('the camera still lets go when settling the view throws', () => {
    const run = loopWhere({ 'ViewPhase.settle': fail(() => 'borders broke') })
    run.tick()
    expect(run.ran).toContain('ViewPhase.release')
  })

  test('an early throw that repeats leaves the rest of the tick running and is told once', () => {
    const run = loopWhere({ 'EventsPhase.pollBang': fail(() => 'bang broke') })
    for (let i = 0; i < 5; i++) {
      run.tick()
    }
    expect(run.ran).toContain('DrawPhase.present')
    expect(run.ran).toContain('HudPhase.after')
    expect(run.ran).toContain('DirectorPhase.step')
    expect(run.shown).toHaveLength(1)
  })

  test('a fault whose words change every tick is told a few times only', () => {
    let n = 0
    const run = loopWhere({ 'CensusPhase.systems': fail(() => `row ${n++}`) })
    for (let i = 0; i < 40; i++) {
      run.tick()
    }
    expect(run.shown.length).toBeLessThanOrEqual(3)
  })

  test('without a view nothing is painted, and the HUD still runs', () => {
    const run = loopWhere({ 'ViewPhase.build': fail(() => 'view broke') })
    run.tick()
    expect(run.ran.filter((name) => name.startsWith('DrawPhase.'))).toEqual([])
    expect(run.ran).toContain('HudPhase.update')
    expect(run.ran).toContain('HudPhase.after')
    expect(run.ran).toContain('DirectorPhase.step')
  })

  test('without a resolved selection the selection is not observed, and the picture is drawn', () => {
    const run = loopWhere({ 'SelectionPhase.resolve': fail(() => 'resolve broke') })
    run.tick()
    expect(run.ran).not.toContain('SelectionPhase.observe')
    expect(run.ran).not.toContain('CardPhase.show')
    expect(run.ran).toContain('DrawPhase.present')
  })

  test('a failed drain does not hand the last batch of records on again', () => {
    let breaks = false
    const run = loopWhere({
      'EventsPhase.drainFeed': (() => {
        if (breaks) {
          throw new Error('drain broke')
        }
      }) as () => never,
    })
    run.tick()
    breaks = true
    run.tick()
    expect(run.feedBatches).toHaveLength(2)
    expect(run.feedBatches[1]).toEqual([])
  })
})
