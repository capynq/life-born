import { describe, expect, test } from 'bun:test'
import { PausedReading } from '../src/app/pausedReading'

describe('the HUD age while paused', () => {
  test('it reads through while running', () => {
    const age = new PausedReading()
    expect(age.read(false, 10)).toBe(10)
    expect(age.read(false, 12)).toBe(12)
  })

  test('it holds the last shown value while paused, even as in-flight steps land', () => {
    const age = new PausedReading()
    age.read(false, 130.77)
    expect(age.read(true, 131.1)).toBe(130.77)
    expect(age.read(true, 131.47)).toBe(130.77)
    expect(age.read(true, 131.47)).toBe(130.77)
  })

  test('it lets go on resume and latches again on the next pause', () => {
    const age = new PausedReading()
    age.read(false, 5)
    age.read(true, 6)
    expect(age.read(false, 6)).toBe(6)
    expect(age.read(false, 9)).toBe(9)
    expect(age.read(true, 9.4)).toBe(9)
  })

  test('a page that starts paused reads through', () => {
    const age = new PausedReading()
    expect(age.read(true, 0)).toBe(0)
    expect(age.read(true, 42)).toBe(42)
  })
})
