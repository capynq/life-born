import { describe, expect, test } from 'bun:test'
import type { Hands } from '../src/story/hands/hands'
import { Afar } from '../src/story/hands/press/afar'
import type { Seam } from '../src/story/hands/weld/seam'
import { Melting } from '../src/story/hands/weld/melting'
import type { Torch } from '../src/story/hands/weld/torch'

const REACH = 30
const SHIP = { col: 100, row: 0 }

/* He stands `col` cells along, the torch in hand, and the pointer lies on an open plate at SHIP. */
function pointsFrom(col: number): Afar {
  const pilot = { col, row: 0 }
  const torch = { near: () => Math.abs(SHIP.col - pilot.col) < REACH } as unknown as Torch
  const target = new Melting(torch, {} as Seam, SHIP, 0)
  const here = { height: () => 0 }
  const hands = { bench: { pilot, here }, pointer: { x: SHIP.col, y: 0 }, busy: false, held: { item: null }, gear: { chosen: 'torch' }, pickAt: () => ({ target }) }
  const afar = new Afar()
  afar.step(1, hands as unknown as Hands)
  return afar
}

describe('the pointer on an open plate of hers', () => {
  test('out of the torch\'s reach: the game goes on', () => {
    expect(() => pointsFrom(0)).not.toThrow()
  })

  test('within it: nothing is too far', () => {
    expect(pointsFrom(SHIP.col - 10).end).toBeNull()
  })
})
