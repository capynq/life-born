import { afterEach, describe, expect, test } from 'bun:test'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { clearOutputs, draftOf, keepDrafts } from '../scripts/shots/outputs'
import { expand, parsePlan } from '../scripts/shots/plan'
import { turnError } from '../scripts/shots/report'
import { EXIT_NO_BROWSER, EXIT_NO_LOCK } from '../scripts/shots/shots.constants'

const made: string[] = []
const scratch = (): string => {
  const dir = mkdtempSync(join(tmpdir(), 'shots-test-'))
  made.push(dir)
  return dir
}
afterEach(() => made.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true })))

const put = (dir: string, files: string[]): void => {
  for (const file of files) {
    mkdirSync(dirname(join(dir, file)), { recursive: true })
    writeFileSync(join(dir, file), file)
  }
}

describe('shots: what a run writes', () => {
  test('a run first removes the files of its plan, both sides, and no others', () => {
    const shots = parsePlan({ save: 'a', shots: [{ name: 'one', zoom: [1, 2] }, { name: 'two' }, { name: 'dive', film: { seconds: 1, fps: 3, zoom: { from: 1, to: 2 } } }] }, '/p')
    const out = scratch()
    const stale = ['sheet.png', 'one.1.png', 'one.2.before.png', 'two.png', 'two.part.png', 'dive.gif', 'frames/dive/0000.png', 'frames/dive.before/0007.png']
    const other = ['notes.txt', 'one.png', 'other.png', 'two.gif', 'frames/other/0000.png']
    put(out, [...stale, ...other])
    clearOutputs(out, shots, expand(shots))
    expect(stale.filter((file) => existsSync(join(out, file)))).toEqual([])
    expect(other.filter((file) => !existsSync(join(out, file)))).toEqual([])
  })

  test('only an accepted picture gets its name; a rejected one is removed', () => {
    const out = scratch()
    const good = join(out, 'good.png')
    const bad = join(out, 'bad.png')
    put(out, ['good.part.png', 'bad.part.png'])
    keepDrafts([good], [good])
    keepDrafts([], [bad])
    expect(readdirSync(out)).toEqual(['good.png'])
    expect(draftOf(bad)).toBe(join(out, 'bad.part.png'))
  })
})

describe('shots: a turn that ends the run', () => {
  test('no lock and no browser stop it, anything else is tried again', () => {
    expect(turnError(EXIT_NO_LOCK, '')).toContain('no browser lock')
    expect(turnError(EXIT_NO_BROWSER, 'no such file')).toBe('the browser cannot start: no such file')
    expect([0, 1, 2].map((code) => turnError(code, ''))).toEqual([null, null, null])
  })

  test('a browser that cannot start ends the turn with its reason and frees the lock', async () => {
    const dir = scratch()
    const job = join(dir, 'job.json')
    const results = join(dir, 'results.json')
    const lock = join(dir, 'browser.lock')
    writeFileSync(job, JSON.stringify({ kind: 'shoot', lock, lockWaitMs: 1000, url: 'http://127.0.0.1:1', shots: [], cells: [], todo: [], outDir: dir, suffix: '', results }))
    const turn = Bun.spawn([process.execPath, join(import.meta.dir, '../scripts/shots/turn.ts'), job], { env: { ...process.env, CHROME_PATH: join(dir, 'no-such-browser') }, stdout: 'ignore', stderr: 'ignore' })
    expect(await turn.exited).toBe(EXIT_NO_BROWSER)
    expect(readFileSync(`${job}.why`, 'utf8')).toContain('no-such-browser')
    expect(existsSync(lock)).toBe(false)
    expect(existsSync(results)).toBe(false)
  }, 30000)
})
