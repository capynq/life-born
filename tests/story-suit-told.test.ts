import { describe, expect, test } from 'bun:test'
import { GroundCues } from '../src/story/hints/groundCues'
import { AsOne } from '../src/story/suit/mask/asOne'
import { landed } from './helpers/hintsRig'

/* He stands on even dry ground, far from her, with the mask on, what is told of anything else done with. */
function told() {
  const r = landed()
  r.draw()
  r.stand({ col: r.scene.ship.col + 90, row: r.scene.ship.row + 40 })
  r.go(0.3)
  const { suit } = r.hands.gear
  const { lore } = r.scene.ports.finds
  const cues = new GroundCues(r.scene, r.input, (act) => lore.did(act as never))
  const acts = (s: number): string[] => {
    for (let k = 0; k < s * 30; k++) {
      suit.step(1 / 30)
      cues.step(1 / 30)
    }
    return cues.cues().map((k) => k.act)
  }
  return { ...r, suit, acts, does: (act: string): number => lore.times(act as never) }
}

describe('what is told of the mask', () => {
  test('its key the first time he wears it, and no longer once he took it off himself', () => {
    const r = told()
    expect(r.acts(1)).not.toContain('unmask')
    r.suit.wear('mask')
    expect(r.acts(3)).toContain('unmask')
    r.suit.lay('mask', { sysId: 1, slot: 1, moon: -1, spot: 5 }, r.pilot)
    r.acts(0.2)
    expect(r.does('unmask')).toBe(1)
    r.suit.wear('mask')
    expect(r.acts(3)).not.toContain('unmask')
  })

  test('and as soon as one of the village flees from him', () => {
    const r = told()
    r.suit.wear('mask')
    r.acts(1)
    r.suit.lay('mask', { sysId: 1, slot: 1, moon: -1, spot: 5 }, r.pilot)
    r.acts(0.2)
    r.suit.wear('mask')
    r.acts(3)
    r.suit.feared = true
    expect(r.acts(0.2)[0]).toBe('unmask')
  })

  test('nothing at all while those who hunt are at him', () => {
    const r = told()
    r.suit.wear('mask')
    r.acts(0.5)
    const hunt = new AsOne()
    Object.defineProperty(r.scene, 'hunters', { value: { hunt, near: null, beasts: [{ col: r.pilot.col + 20, row: r.pilot.row }] } })
    hunt.is = 'sniffs'
    expect(r.acts(0.2)).toEqual([])
    hunt.is = 'beside'
    expect(r.acts(0.2).length).toBeGreaterThan(0)
  })
})
