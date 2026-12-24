import { resolve } from 'node:path'
import { answer } from './find/answer'
import { loadIndex } from './find/buildIndex'
import { whoLines } from './find/links'
import { mapLines } from './find/map'
import { measureLines } from './find/measure/measure'

/* bun run find -- "<plain question>" | --who <file> | --map [folder] | --measure. Searches this repo only, on this machine; the index builds itself. */

const USAGE = ['bun run find -- "<plain question>"   the files that answer it, and their tests', 'bun run find -- --who <file>         who imports it and what it imports', 'bun run find -- --map [folder]       the folders, one line each', 'bun run find -- --measure            how often the 40 known questions find their file']

const root = resolve(import.meta.dir, '..')
const [first, second] = process.argv.slice(2)

function lines(): string[] {
  if (first === undefined || first === '--help' || (first === '--who' && second === undefined)) return USAGE
  const index = loadIndex(root)
  if (first === '--who') return whoLines(root, index, second)
  if (first === '--map') return mapLines(root, index, second)
  if (first === '--measure') return measureLines(index)
  return answer(root, index, process.argv.slice(2).join(' '))
}

console.log(lines().join('\n'))
