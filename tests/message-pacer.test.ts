import { describe, expect, test } from 'bun:test'
import { MESSAGE_GAP_MS } from '../src/app/finaleTiming'
import { MessagePacer } from '../src/ui/messagePacer'
import { say } from '../src/ui/messages'
import { isFeaturedMessage } from '../src/ui/toastPolicy'

function rig(start = 1000) {
  let now = start
  const shown: { at: number; text: string }[] = []
  const pending: { due: number; run: () => void; live: boolean }[] = []
  const pacer = new MessagePacer(
    (messages) => {
      for (const message of messages) {
        shown.push({ at: now, text: message.text })
      }
    },
    () => now,
    (run, ms) => {
      const item = { due: now + ms, run, live: true }
      pending.push(item)
      return () => {
        item.live = false
      }
    },
  )
  const advance = (ms: number): void => {
    const target = now + ms
    for (;;) {
      const next = pending.filter((item) => item.live && item.due <= target).sort((a, b) => a.due - b.due)[0]
      if (next === undefined) {
        break
      }
      next.live = false
      now = next.due
      next.run()
    }
    now = target
  }
  return { pacer, shown, advance }
}

describe('MessagePacer', () => {
  test('two messages pushed together land at least the gap apart', () => {
    const { pacer, shown, advance } = rig()
    pacer.push([say('fateRipGalaxies'), say('fateSlowing')])
    expect(shown.length).toBe(1)
    advance(MESSAGE_GAP_MS - 1)
    expect(shown.length).toBe(1)
    advance(1)
    expect(shown.length).toBe(2)
    expect(shown[1].at - shown[0].at).toBeGreaterThanOrEqual(MESSAGE_GAP_MS)
  })

  test('a burst keeps the gap between every pair, in order', () => {
    const { pacer, shown, advance } = rig()
    const messages = [say('fateRipGalaxies'), say('fateSlowing'), say('fateRipSystems')]
    pacer.push(messages)
    advance(MESSAGE_GAP_MS * 3)
    expect(shown.map((s) => s.text)).toEqual(messages.map((m) => m.text))
    for (let k = 1; k < shown.length; k++) {
      expect(shown[k].at - shown[k - 1].at).toBeGreaterThanOrEqual(MESSAGE_GAP_MS)
    }
  })

  test('a message pushed long after the last one shows at once', () => {
    const { pacer, shown, advance } = rig()
    pacer.push([say('fateRipSystems')])
    advance(MESSAGE_GAP_MS * 4)
    pacer.push([say('fateSlowing')])
    expect(shown.length).toBe(2)
  })

  test('cancel returns the still-queued messages and stops their timers', () => {
    const { pacer, shown, advance } = rig()
    const first = say('fateRipGalaxies')
    const second = say('fateSlowing')
    const third = say('fateRipSystems')
    pacer.push([first, second, third])
    expect(shown.length).toBe(1)
    const pending = pacer.cancel()
    expect(pending.map((m) => m.text)).toEqual([second.text, third.text])
    advance(MESSAGE_GAP_MS * 4)
    expect(shown.map((s) => s.text)).toEqual([first.text])
  })

  test('fate messages are featured, so the routine toast throttle does not drop them', () => {
    expect(isFeaturedMessage(say('fateRipGalaxies'))).toBe(true)
    expect(isFeaturedMessage(say('fateSlowing'))).toBe(true)
    expect(isFeaturedMessage(say('fateRipSystems'))).toBe(true)
    expect(isFeaturedMessage(say('fateTurnaround'))).toBe(true)
  })
})
