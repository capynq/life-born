import { describe, expect, test } from 'bun:test'
import { RULES_VERSION } from '../src/save/format'
import { SimHost, type SimHostOptions } from '../src/worker/simHost'

const CHANGE_MESSAGE = 'Component names changed: bump RULES_VERSION in src/save/format.ts, add a migration if records need one, then update this pin. New body columns must be optional in Bodies.importState with a default.'

const PINNED_RULES_VERSION = 4
const BODY_COLUMNS = ['age', 'ax', 'ay', 'evalKind', 'evalMass', 'flags', 'heldX', 'heldY', 'id', 'kickVx', 'kickVy', 'kind', 'lastStep', 'mass', 'metal', 'nextStep', 'radius', 'rot', 'rotAge', 'rung', 'seed', 'spin', 'tilt', 'touched', 'vx', 'vy', 'water', 'x', 'y']
const COMPONENTS = ['binary', 'planetSystems', 'stellarFuel']
const PINNED: Record<string, { options: Partial<SimHostOptions>; components: string[]; columns: string[] }> = {
  'the default cosmos universe': { options: {}, components: COMPONENTS, columns: BODY_COLUMNS },
  'the legacy universe (cosmos: false)': { options: { cosmos: false }, components: COMPONENTS, columns: BODY_COLUMNS },
  "galaxy 'a' (default cosmos)": { options: { galaxy: 'a' }, components: COMPONENTS, columns: BODY_COLUMNS },
}

function sameList(actual: readonly string[], pinned: readonly string[]): boolean {
  return actual.join(',') === pinned.join(',')
}

function pinnedLists(options: Partial<SimHostOptions>): { components: string[]; columns: string[] } {
  const host = new SimHost({ seed: 2, threads: 0, ...options })
  return {
    components: Object.keys(host.region.snapshot().components).sort(),
    columns: Object.keys(host.region.bodies.exportState().arrays).sort(),
  }
}

describe('the saved component names and body columns', () => {
  test('RULES_VERSION matches the pinned rules version', () => {
    expect(RULES_VERSION).toBe(PINNED_RULES_VERSION)
  })

  for (const [label, pin] of Object.entries(PINNED)) {
    test(`${label} keeps its pinned components and body columns`, () => {
      const lists = pinnedLists(pin.options)
      if (!sameList(lists.components, pin.components)) {
        throw new Error(`${CHANGE_MESSAGE} ${label} components: pinned [${pin.components.join(', ')}], now [${lists.components.join(', ')}]`)
      }
      if (!sameList(lists.columns, pin.columns)) {
        throw new Error(`${CHANGE_MESSAGE} ${label} body columns: pinned [${pin.columns.join(', ')}], now [${lists.columns.join(', ')}]`)
      }
      expect(lists).toEqual({ components: pin.components, columns: pin.columns })
    })
  }
})
