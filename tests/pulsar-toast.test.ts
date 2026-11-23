import { describe, expect, test } from 'bun:test'
import type { SimEvent } from '../src/engine/events'
import { ToastPolicy } from '../src/ui/toastPolicy'

function died(end: 'whiteDwarf' | 'neutronStar' | 'blackHole'): SimEvent {
  return { type: 'starDied', time: 12, id: 4, x: 30, y: 40, mass: 60, end, remnantId: 9, ejectaMass: 1, supernova: end !== 'whiteDwarf' } as unknown as SimEvent
}

describe('the pulsar toast', () => {
  test('points at the pulsar itself, so a click flies to it while it exists', () => {
    const messages = new ToastPolicy().onEvent(died('neutronStar'), 0)
    const pulsar = messages.find((m) => m.text === 'A pulsar is born')
    expect(pulsar?.where).toEqual({ subject: { kind: 'star', id: 9 }, x: 30, y: 40, time: 12 })
  })

  test('other death toasts keep their place-only target', () => {
    const messages = new ToastPolicy().onEvent(died('whiteDwarf'), 0)
    expect(messages.every((m) => m.where === undefined)).toBe(true)
  })
})
