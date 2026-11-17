import { describe, expect, test } from 'bun:test'
import { ToastStack } from '../src/ui/toasts'

describe('toast stack', () => {
  test('clearing events keeps hints on screen', () => {
    const stack = new ToastStack()
    stack.add('hint', 'No habitable worlds yet')
    stack.add('event', 'A star dies')
    const removed = stack.clearEvents()
    expect(removed.map((item) => item.text)).toEqual(['A star dies'])
    expect(stack.visible.map((item) => item.text)).toEqual(['No habitable worlds yet'])
    expect(stack.visible[0].kind).toBe('hint')
  })

  test('a hint shown alongside events survives a later clear', () => {
    const stack = new ToastStack()
    stack.add('event', 'A star ignites')
    stack.add('hint', 'Esc stops following')
    stack.clearEvents()
    stack.add('event', 'Two stars collide')
    stack.clearEvents()
    expect(stack.visible.map((item) => item.kind)).toEqual(['hint'])
  })

  test('only the two newest toasts stay visible and the oldest are evicted', () => {
    const stack = new ToastStack()
    stack.add('event', 'one')
    stack.add('event', 'two')
    const { evicted } = stack.add('hint', 'three')
    expect(evicted.map((item) => item.text)).toEqual(['one'])
    expect(stack.visible.map((item) => item.text)).toEqual(['two', 'three'])
  })

  test('removing a toast by id leaves the others alone', () => {
    const stack = new ToastStack()
    const first = stack.add('event', 'one').item
    const second = stack.add('event', 'two').item
    stack.remove(first.id)
    expect(stack.visible.map((item) => item.id)).toEqual([second.id])
  })
})
