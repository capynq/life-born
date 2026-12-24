import { afterAll, describe, expect, test } from 'bun:test'
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { answer, resultsOf } from '../../scripts/find/answer'
import { buildIndex, loadIndex } from '../../scripts/find/buildIndex'
import { filesNamed, whoLines } from '../../scripts/find/links'
import { mapLines } from '../../scripts/find/map'

/* `bun run find` on a small tree of its own, so no edit of the project moves a result. How well it does on the project is measured by hand: `bun run find -- --measure`. */

const SAMPLE: Record<string, string> = {
  'CLAUDE.md': '# Sample\n\n- `src/sim`: bodies and gravity.\n',
  'src/sim/merge.ts': '/* Two bodies that touch become one. */\nexport function mergeInto(): void {}\n',
  'src/sim/rng.ts': '/* Seeded dice: a universe replays the same. */\nexport class Rng {}\n',
  'src/ui/README.md': '# HUD\n\nCards and windows over the canvas.\n',
  'src/ui/civCard.ts': '/* The card of a civilisation. */\nexport class CivCard {}\n',
  'src/ui/input.ts': '/* Keys of the HUD. */\nexport const hudKeys = 1\n',
  'src/app/input.ts': "/* Wheel and drag over the map. */\nimport { hudKeys } from '../ui/input'\nexport const mapKeys = hudKeys\n",
  'src/app/handOn.ts': "import { mergeInto } from '../sim/merge'\nexport { mergeInto }\n",
  'src/app/patterns.ts': 'export const tick = /`/g\nexport const quotes = (s: string): boolean => /[\'"]/.test(s)\nexport function afterThem(): void {}\nexport const half = (a: number): number => a / 2 / 1\nexport const text = `x`\n',
  'src/render/CLAUDE.md': '# Render\n\n- scene.ts draws each frame.\n- Stained glass (`glass/`): a coloured region for each people.\n',
  'src/render/glass/glass.ts': '/* The lattice of one pane. */\nexport const pane = 1\n',
  'src/render/sparks/spark.ts': '/* One spark of a burst. */\nexport const spark = 1\n',
  'tests/merge.test.ts': "import { mergeInto } from '../src/sim/merge'\nmergeInto()\n",
}

const root = mkdtempSync(join(tmpdir(), 'find-'))
const put = (path: string, text: string): void => {
  mkdirSync(dirname(join(root, path)), { recursive: true })
  writeFileSync(join(root, path), text)
}
for (const [path, text] of Object.entries(SAMPLE)) put(path, text)
symlinkSync('../ui', join(root, 'src/sim/linked.ts'))
const index = buildIndex(root)

afterAll(() => rmSync(root, { recursive: true, force: true }))

const first = (question: string): string => resultsOf(index, question)[0].path

describe('find', () => {
  test('a question in plain words, with a synonym, finds its file first', () => {
    expect(first('how do two rocks that bump join')).toBe('src/sim/merge.ts')
    expect(first('what keeps the dice the same')).toBe('src/sim/rng.ts')
    expect(first('the window for a people')).toBe('src/ui/civCard.ts')
  })

  test('an answer is at most 8 lines: places with what they are, then the tests of the best', () => {
    const lines = answer(root, index, 'two bodies that touch')
    expect(lines.length).toBeLessThanOrEqual(8)
    expect(lines[0]).toBe('src/sim/merge.ts:1  Two bodies that touch become one.')
    expect(lines.at(-1)).toBe('tests of merge.ts: tests/merge.test.ts')
  })

  test('--who shows every file of a shared name, and the declaring file of an export', () => {
    expect(whoLines(root, index, 'input')).toEqual(['input may be any of these; name one:', '  src/app/input.ts', '  src/ui/input.ts'])
    expect(whoLines(root, index, 'mergeInto')).toEqual(['src/sim/merge.ts', 'imported by 2:', '  src/app/handOn.ts', '  tests/merge.test.ts', 'imports 0:'])
  })

  test('--who and --map take a path from the root of the disk', () => {
    expect(whoLines(root, index, join(root, 'src/ui/input.ts'))).toEqual(whoLines(root, index, 'src/ui/input.ts'))
    expect(mapLines(root, index, join(root, 'src/render'))).toEqual(mapLines(root, index, 'src/render/'))
  })

  test('--map takes a purpose from a note or a README, and says nothing where neither does', () => {
    expect(mapLines(root, index)).toEqual(['src/ (0)', 'src/app/ (3)', 'src/render/ (0)', 'src/sim/ (2)  bodies and gravity.', 'src/ui/ (2)  Cards and windows over the canvas.', 'tests/ (1)'])
    expect(mapLines(root, index, 'src/render')).toEqual(['src/render/ (0)', 'src/render/glass/ (1)  Stained glass (glass/): a coloured region for each people.', 'src/render/sparks/ (1)'])
    expect(mapLines(root, index, 'src/render/sparks')).toContain('  spark.ts  One spark of a burst.')
  })

  test('a quote or backtick inside a regex hides nothing after it', () => {
    for (const name of ['tick', 'quotes', 'afterThem', 'half', 'text']) expect(filesNamed(index, name).map((e) => e.path)).toEqual(['src/app/patterns.ts'])
  })

  test('the stored index is rebuilt when the tree has changed', () => {
    expect(filesNamed(loadIndex(root), 'quasar')).toHaveLength(0)
    put('src/sim/quasar.ts', 'export const quasar = 1\n')
    expect(filesNamed(loadIndex(root), 'quasar')).toHaveLength(1)
  })
})
