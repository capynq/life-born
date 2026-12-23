import { afterAll, describe, expect, test } from 'bun:test'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { lineComments } from '../scripts/checks/comments'

const slashes = '/'.repeat(2)
const temp = mkdtempSync(join(tmpdir(), 'comments-'))
afterAll(() => rmSync(temp, { recursive: true, force: true }))

describe('line comments', () => {
  test('a line comment is found, a directive and a web address are not', () => {
    for (const dir of ['src', 'tests', 'scripts']) mkdirSync(join(temp, dir), { recursive: true })
    writeFileSync(join(temp, 'src/a.ts'), [`const a = 1 ${slashes} why`, `${slashes} @ts-expect-error`, `${slashes} eslint-disable-next-line`, `${slashes}/ <reference types="bun" />`, `const u = 'http:${slashes}example.invalid'`, 'const p = /^dist\\//', '/* kept */', ''].join('\n'))
    writeFileSync(join(temp, 'scripts/b.bin'), `\0${slashes} binary`)
    writeFileSync(join(temp, 'src/c.ts'), `const u = 'https:${slashes}example.invalid/x' ${slashes} why\n`)
    writeFileSync(join(temp, 'vite.config.ts'), `${slashes} see http notes\n`)
    expect(lineComments(temp).sort()).toEqual([`src/a.ts:1: const a = 1 ${slashes} why`, `src/c.ts:1: const u = 'https:${slashes}example.invalid/x' ${slashes} why`, `vite.config.ts:1: ${slashes} see http notes`])
  })

  test('the tree has none', () => {
    expect(lineComments(resolve(import.meta.dir, '..'))).toEqual([])
  })
})
