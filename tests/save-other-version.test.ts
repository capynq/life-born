import { afterEach, describe, expect, test } from 'bun:test'
import { configUniverseDefaults, type BootPlan } from '../src/save/boot'
import { memoryStorage, readIndex, writeIndex, type KeyValueStorage } from '../src/save/db'
import { isCurrentSave, RULES_VERSION, SAVE_FORMAT, SIM_FINGERPRINT, universeKey, type SaveIndexEntry } from '../src/save/format'
import { rememberResumeFailure } from '../src/save/persist'
import { OTHER_VERSION_LINES, RESUME_FAILED_NOTICE, UNREADABLE_SAVE_LINE } from '../src/save/save.constants'
import { bootSaves } from '../src/save/startup'
import { StubElement } from './helpers/stubDom'

const globals = globalThis as unknown as Record<string, unknown>
const DEFAULTS = configUniverseDefaults()

function entry(change: Partial<SaveIndexEntry> = {}): SaveIndexEntry {
  return {
    key: universeKey(2, DEFAULTS),
    seed: 2,
    options: DEFAULTS,
    savedAt: 5,
    steps: 9000,
    format: SAVE_FORMAT,
    rules: RULES_VERSION,
    fingerprint: SIM_FINGERPRINT,
    summary: { simTime: 300, epochTime: 300, stars: 10, galaxies: 1, habitable: 0, yourStars: 0, heading: 'h' },
    ...change,
  }
}

interface Opened {
  page: StubElement
  local: KeyValueStorage
  plan: Promise<BootPlan>
  notice: () => string | null
}

async function open(search: string, saved: SaveIndexEntry, session: KeyValueStorage = memoryStorage()): Promise<Opened> {
  const local = memoryStorage()
  writeIndex(local, [saved])
  const page = new StubElement()
  page.isPage = true
  globals.window = { localStorage: local, sessionStorage: session, addEventListener: () => {}, removeEventListener: () => {} }
  globals.document = { createElement: (tag: string) => new StubElement(tag), getElementById: () => page, activeElement: null }
  globals.location = { search }
  let notice: string | null = null
  const plan = new Promise<BootPlan>((resolve) => {
    void bootSaves((started, env) => {
      notice = env.notice
      resolve(started)
    })
  })
  for (let turn = 0; turn < 20 && page.children.length === 0; turn++) {
    await Promise.resolve()
  }
  return { page, local, plan, notice: () => notice }
}

const texts = (page: StubElement, match: (node: StubElement) => boolean): string[] => page.find(match).map((node) => node.textContent)
const buttons = (page: StubElement): string[] => texts(page, (node) => node.tag === 'button')

afterEach(() => {
  delete globals.window
  delete globals.document
  delete globals.location
})

describe('a save of another version', () => {
  const others: [string, Partial<SaveIndexEntry>][] = [
    ['older rules', { rules: RULES_VERSION - 1 }],
    ['newer rules', { rules: RULES_VERSION + 1 }],
    ['no rules field', { rules: undefined }],
    ['another save format', { format: SAVE_FORMAT + 1 }],
  ]

  for (const [name, change] of others) {
    test(`${name}: the player is told, the one way on is a new universe with another seed, and the save stays listed as it was`, async () => {
      const saved = entry(change)
      expect(isCurrentSave(saved)).toBe(false)
      const { page, local, plan } = await open('?seed=2', saved)
      expect(texts(page, (node) => node.className === 'welcome-line')).toEqual([...OTHER_VERSION_LINES])
      expect(buttons(page)).toEqual(['New Big Bang', 'Open universe…'])
      page.find((node) => node.tag === 'button')[0].click()
      const started = await plan
      expect(started.kind).toBe('fresh')
      expect(started.kind === 'fresh' && started.seed).not.toBe(2)
      expect(readIndex(local)).toEqual([JSON.parse(JSON.stringify(saved))])
    })
  }

  test('a url for another seed starts it at once', async () => {
    const { page, plan } = await open('?seed=3', entry({ rules: RULES_VERSION - 1 }))
    const started = await plan
    expect(started.kind === 'fresh' && started.seed).toBe(3)
    expect(page.children).toHaveLength(0)
  })
})

describe('a save of this version that cannot be read', () => {
  test('keeps its own message and offers the seed again', async () => {
    const { page } = await open('', entry())
    expect(texts(page, (node) => node.className === 'welcome-line')).toEqual([UNREADABLE_SAVE_LINE])
    expect(buttons(page)).toEqual(['Begin seed 2 again', 'New Big Bang', 'Open universe…'])
  })
})

describe('a save of this version that the worker cannot resume', () => {
  test('a new universe under another seed begins with a notice, the saved one stays listed, and the next boot asks before anything starts', async () => {
    const saved = entry()
    const session = memoryStorage()
    globals.window = { sessionStorage: session }
    rememberResumeFailure({ options: saved.options })

    const first = await open('?seed=2', saved, session)
    const plan = await first.plan
    expect(first.notice()).toBe(RESUME_FAILED_NOTICE)
    expect(plan.kind).toBe('fresh')
    if (plan.kind !== 'fresh') {
      return
    }
    expect(plan.options).toEqual(saved.options)
    expect(universeKey(plan.seed, plan.options)).not.toBe(saved.key)
    expect(readIndex(first.local)).toEqual([JSON.parse(JSON.stringify(saved))])

    const next = await open('?seed=2', saved, session)
    expect(buttons(next.page)).toContain('New Big Bang')
  })
})
