/* Test files that may run no test in an ordinary verify, each with why. The long part, which sets LONG_GOLDEN, takes no excuse from here. */

export const OPTIONAL_CEILING = 1

export const OPTIONAL_TESTS: Readonly<Record<string, string>> = {
  'tests/galaxy-a-resume.test.ts': 'its one test needs LONG_GOLDEN; the long part of verify runs it',
}
