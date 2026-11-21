import { describe, expect, test } from 'bun:test'
import { SpeedControl } from '../src/ui/speed'

describe('SpeedControl halt', () => {
  test('halting pauses the sim and locks every speed change', () => {
    const speed = new SpeedControl(4)
    speed.halt()
    expect(speed.paused).toBe(true)
    expect(speed.isLocked).toBe(true)
    speed.togglePause()
    expect(speed.paused).toBe(true)
    speed.setRate(16)
    speed.faster()
    speed.slower()
    speed.reset()
    expect(speed.paused).toBe(true)
    expect(speed.effective).toBe(4)
  })

  test('before a halt the controls work as before', () => {
    const speed = new SpeedControl(1)
    expect(speed.isLocked).toBe(false)
    speed.togglePause()
    speed.togglePause()
    speed.setRate(8)
    expect(speed.speed).toBe(8)
  })
})
