import { afterAll } from 'bun:test'
import { mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { checkRules } from '../../scripts/checks/rules'
import { LIST_FILE } from '../../scripts/checks/rules/limits.constants'

/* Throwaway trees for the code rules, removed with the test file that made them. */

export function ruleTrees(label: string) {
  const temp = mkdtempSync(join(tmpdir(), label))
  afterAll(() => rmSync(temp, { recursive: true, force: true }))
  let made = 0
  const tree = (files: Record<string, string>): string => {
    const root = join(temp, `${made++}`)
    for (const [file, text] of Object.entries(files)) write(root, file, text)
    return root
  }
  /* A tree with a list written for it. */
  const listed = (files: Record<string, string>): string => {
    const root = tree({ [LIST_FILE]: '', ...files })
    checkRules(root, { write: true, acceptNew: true })
    return root
  }
  return { tree, listed }
}

export function write(root: string, file: string, text: string): void {
  mkdirSync(dirname(join(root, file)), { recursive: true })
  writeFileSync(join(root, file), text)
}

export function move(root: string, from: string, to: string): void {
  mkdirSync(dirname(join(root, to)), { recursive: true })
  renameSync(join(root, from), join(root, to))
}

/* The list's lines without the print of the code. */
export const list = (root: string): string[] =>
  readFileSync(join(root, LIST_FILE), 'utf8')
    .split('\n')
    .filter((line) => line !== '' && !line.startsWith('#'))
    .map((line) => line.split(' ').slice(0, 4).join(' '))

export const times = (n: number, line: (i: number) => string): string => Array.from({ length: n }, (_, i) => line(i)).join('\n')
export const long = (name: string, lines: number, call = 'f()'): string => `export function ${name}(): void {\n${`${call}\n`.repeat(lines - 2)}}\n`
export const lets = (n: number): string => times(n, (i) => `let v${i} = 0`) + '\n'
export const exported = (n: number): string => times(n, (i) => `export const c${i} = ${i}`) + '\n'
