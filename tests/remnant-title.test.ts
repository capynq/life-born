import { describe, expect, test } from 'bun:test'
import { Naming } from '../src/app/naming'
import type { NamingPort } from '../src/app/ports'
import type { RenameSubject } from '../src/app/renameSubject'
import { SavedBook } from '../src/app/savedBodies'
import { savedRowsOf, type SavedRowsDeps } from '../src/app/savedRows'
import { remnantBook } from '../src/render/remnantBook'
import { Kind } from '../src/sim/bodies'
import { systemOfStar } from '../src/systems/seed'
import type { FrameData } from '../src/worker/protocol'

const SEED = 5
const STAR = 41
const GONE = 77

function namingOver(frame: { count: number; id: number[]; kind: number[]; flags: number[] }, stories: unknown[], subject: RenameSubject | null = null): Naming {
  const port: NamingPort = {
    latest: () => ({ ...frame, time: 9 }) as unknown as FrameData,
    selected: () => null,
    subject: () => subject,
    saveOnce: () => false,
    galaxies: { find: () => undefined, autoNameOf: () => undefined, otherNames: () => [], rename: () => {} },
    quiet: () => true,
    tipsOn: () => true,
    systemOf: (id) => id,
    galaxyNameOfBody: () => undefined,
    heartTitleOf: () => null,
    massOf: () => undefined,
    pushStory: (change) => {
      stories.push(change)
    },
    toast: () => {},
    hint: () => undefined,
  }
  const store = new Map<string, string>()
  const get = (key: string): string | null => store.get(key) ?? null
  const set = (key: string, value: string): void => {
    store.set(key, value)
  }
  const storage = { get, set, getItem: get, setItem: set }
  return new Naming(SEED, storage, 'lifeborn.names.test', undefined, port)
}

const neutronFrame = { count: 1, id: [STAR], kind: [Kind.NeutronStar], flags: [0], mass: [4.2] }
const drawMagnetar = (): void => {
  remnantBook.neutron(STAR, { mass: 4.2, age: 30, progenitor: 60, pulsar: true, beam: 1, periodS: 0.2, sense: 1 }, 1, 0)
}

describe('an unnamed neutron star goes by the word its card says', () => {
  test('in the title of the breadcrumb and the saved list, once it has been drawn', () => {
    expect(namingOver(neutronFrame, []).bodyTitle(STAR)).toBe('Pulsar')
    drawMagnetar()
    expect(namingOver(neutronFrame, []).bodyTitle(STAR)).toBe('Magnetar')
  })

  test('in the line that says what the player named', () => {
    drawMagnetar()
    const stories: unknown[] = []
    const naming = namingOver(neutronFrame, stories, { kind: 'record', body: STAR })
    naming.noteFeed([{ type: 'starBorn', time: 1, subjectId: STAR, otherId: -1, x: 0, y: 0, value: 0 }])
    expect(naming.rename('Lighthouse')).toMatchObject({ ok: true })
    expect(JSON.stringify(stories)).toContain('You named this magnetar Lighthouse')
  })

  test('but the planets of a star that is gone keep the name of its system, never a kind word', () => {
    drawMagnetar()
    const naming = namingOver({ count: 0, id: [], kind: [], flags: [] }, [])
    const designation = systemOfStar(SEED, GONE).designation
    const book = new SavedBook(() => [])
    book.toggle({ kind: 'planet', id: GONE, planet: 0 })
    const bases: string[] = []
    const deps: SavedRowsDeps = {
      seed: SEED,
      book,
      adopted: () => [],
      latest: () => ({ count: 0, id: [], kind: [], sysId: [], flags: [] }) as unknown as FrameData,
      lookup: { slotAt: () => { throw new Error('unused') }, hostSpecOf: () => { throw new Error('unused') }, worldStateOf: () => { throw new Error('unused') }, hostLookOf: () => { throw new Error('unused') } },
      bodyTitle: (id) => {
        bases.push(naming.bodyTitle(id))
        return bases[bases.length - 1]
      },
      focus: () => {},
      jumpToStar: () => {},
      showPlaceOf: () => {},
      selectStar: () => {},
      release: () => {},
      releaseKey: () => {},
    }
    const [row] = savedRowsOf(deps)
    expect(bases).toEqual([designation])
    expect(row.name.startsWith(`${designation} `)).toBe(true)
  })
})
