import { describe, expect, test } from 'bun:test'
import { welcomeButtons, welcomeKeyChoice, type WelcomeView } from '../src/ui/welcome'

const READY: WelcomeView = { heading: 'Welcome back', lines: ['Your universe is 1 year old'], canContinue: true, seed: 42 }
const UNREADABLE: WelcomeView = { heading: 'Welcome back', lines: ['This saved universe could not be read.'], canContinue: false, seed: 42 }

describe('welcome panel', () => {
  test('Continue is focused and Enter picks it', () => {
    const buttons = welcomeButtons(READY)
    expect(buttons.primary.label).toBe('Continue')
    expect(buttons.primary.choice).toBe('continue')
    expect(welcomeKeyChoice('Enter', READY)).toBe('continue')
    expect(welcomeKeyChoice('q', READY)).toBeNull()
  })

  test('an unreadable save offers to begin the seed again', () => {
    const buttons = welcomeButtons(UNREADABLE)
    expect(buttons.primary.label).toBe('Begin seed 42 again')
    expect(buttons.primary.choice).toBe('again')
    expect(welcomeKeyChoice('Enter', UNREADABLE)).toBe('again')
  })

  test("a save of another version offers only a new universe", () => {
    const view: WelcomeView = { ...UNREADABLE, otherVersion: true }
    expect(welcomeButtons(view)).toEqual({ primary: { label: 'New Big Bang', choice: 'new' } })
    expect(welcomeKeyChoice('Enter', view)).toBe('new')
  })

  test('New Big Bang picks a new seed and keeps the old save', () => {
    expect(welcomeButtons(READY).secondary).toEqual({ label: 'New Big Bang', choice: 'new' })
    expect(welcomeButtons(UNREADABLE).secondary).toEqual({ label: 'New Big Bang', choice: 'new' })
  })
})
