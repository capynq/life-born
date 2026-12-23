import { describe, expect, test } from 'bun:test'
import { Glob } from 'bun'
import { readFileSync } from 'node:fs'

describe('one maker of shields', () => {
  test('the page builds CivShields once, so the rail and the card portrait cannot pick different charges', () => {
    const made = [...new Glob('src/**/*.ts').scanSync('.')].flatMap((file) => readFileSync(file, 'utf8').match(/new CivShields\(/g)?.map(() => file) ?? [])
    expect(made).toEqual(['src/app/civWiring.ts'])
  })
})
