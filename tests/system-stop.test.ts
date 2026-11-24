import { describe, expect, test } from 'bun:test'
import { reachedSystemStop, SYSTEM_STOP_TOLERANCE } from '../src/app/systemStop'
import { escapeStep, type EscapeState } from '../src/ui/actions'

const CLOSE: EscapeState = { helpOpen: false, calendarOpen: false, logOpen: false, galaxiesOpen: false, following: true, ended: false, settingsOpen: false, uiHidden: false, closeUp: true, systemStop: true }

/* The Esc ladder of a followed planet, as the action table reads it: the close-up flag is off once the camera sits at the system stop. */
function stepAt(zoom: number, systemZoom: number, following: boolean, inSystemRange = true): ReturnType<typeof escapeStep> {
  const closeUpShown = zoom > 400
  return escapeStep({ ...CLOSE, following, closeUp: closeUpShown && !reachedSystemStop(zoom, systemZoom, false), systemStop: inSystemRange })
}

describe('the system stop of a tight system', () => {
  test('is reached at the frame zoom, with a little room, and not while gliding', () => {
    expect(reachedSystemStop(465.15, 465.15, false)).toBe(true)
    expect(reachedSystemStop(465.15 * SYSTEM_STOP_TOLERANCE, 465.15, false)).toBe(true)
    expect(reachedSystemStop(5000, 465.15, false)).toBe(false)
    expect(reachedSystemStop(465.15, 465.15, true)).toBe(false)
  })

  test('Esc goes close-up, then out of the system, then stops following, then deselects', () => {
    expect(stepAt(10315, 465.15, true)).toBe('leaveCloseUp')
    expect(stepAt(465.15, 465.15, true)).toBe('stepOut')
    expect(stepAt(0.02, 465.15, true, false)).toBe('stopFollowing')
    expect(stepAt(0.02, 465.15, false, false)).toBe('deselect')
  })

  test('a system whose stop lies below Z0 steps out from the stop as before', () => {
    expect(stepAt(98.7, 98.7, true)).toBe('stepOut')
  })
})
