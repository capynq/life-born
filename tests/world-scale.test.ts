import { afterEach, describe, expect, test } from 'bun:test'
import { VOID_CONTRAST_DEFAULT, WORLD, WORLD_SCALE_DEFAULT } from '../src/config'
import { parseWorldParams } from '../src/ui/params'

const original = { scale: WORLD.scale, voidContrast: WORLD.voidContrast }

afterEach(() => {
  Object.assign(WORLD, original)
})

describe('world scale switch', () => {
  test('the default world is the bigger void world', () => {
    expect(WORLD_SCALE_DEFAULT).toBe(1.5)
    expect(VOID_CONTRAST_DEFAULT).toBe(0.08)
    expect(WORLD.scale).toBe(WORLD_SCALE_DEFAULT)
    expect(WORLD.voidContrast).toBe(VOID_CONTRAST_DEFAULT)
    expect(parseWorldParams('')).toEqual({ scale: 1.5, voidContrast: 0.08 })
  })

  test('the old world (world=1, voids=0) parses to one scale unit with no void modes', () => {
    expect(parseWorldParams('?world=1&voids=0')).toEqual({ scale: 1, voidContrast: 0 })
  })
})
