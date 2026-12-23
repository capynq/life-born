import { afterAll, describe, expect, test } from 'bun:test'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { testProblems } from '../scripts/checks/tests'

const temp = mkdtempSync(join(tmpdir(), 'check-tests-'))
afterAll(() => rmSync(temp, { recursive: true, force: true }))

describe('tests that would never run', () => {
  test('a test file verify does not collect and a focused test are refused', () => {
    const files = {
      'tests/a.test.ts': "test('a', () => {})\ntest.only('b', () => {})\nit.only('c', () => {})\ndescribe.only('d', () => {})\ntest.skipIf(true).only('e', () => {})\n",
      'tests/fine.test.ts': "const only = list.only\nconst text = 'test.only('\n/* describe.only */\ntest.skip('only', () => {})\n",
      'tests/b.test.tsx': '',
      'tests/c.spec.ts': '',
      'src/render/d.test.ts': '',
      'scripts/e_test.js': '',
      'node_modules/x/f.test.ts': '',
      'out/g.spec.ts': '',
      '.claude/h.test.ts': '',
    }
    for (const [file, text] of Object.entries(files)) {
      mkdirSync(dirname(join(temp, file)), { recursive: true })
      writeFileSync(join(temp, file), text)
    }
    expect(testProblems(temp).map((line) => line.split(': ')[0])).toEqual(['scripts/e_test.js', 'src/render/d.test.ts', 'tests/b.test.tsx', 'tests/c.spec.ts', 'tests/a.test.ts:2', 'tests/a.test.ts:3', 'tests/a.test.ts:4', 'tests/a.test.ts:5'])
  })

  test('the tree has none', () => {
    expect(testProblems(resolve(import.meta.dir, '..'))).toEqual([])
  })
})
