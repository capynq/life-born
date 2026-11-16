import { describe, expect, test } from 'bun:test'
import { ART_SCALE, SPACE_COLOR } from '../src/config'

describe('config', () => {
  test('ART_SCALE is 3', () => {
    expect(ART_SCALE).toBe(3)
  })

  test('SPACE_COLOR is a six-digit lowercase hex color', () => {
    expect(SPACE_COLOR).toMatch(/^#[0-9a-f]{6}$/)
  })
})
