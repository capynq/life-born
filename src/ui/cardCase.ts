/* The card's voice (LB-124 card): the line builders write caps data lines, which the HUD focus line, the hover tips and the Codex share; the card shows them in sentence case. A word with a lower-case letter or a digit is a name, a designation or a number and stays as written; single letters (a key, a unit, a moon's numeral, a pair's A and B) except the article A, unit symbols and Roman numerals stay caps; Earth, Sun and Jupiter keep their capital; every other caps word is lowered, and a line that starts with a word starts with a capital. */

const KEEP = new Set(['MYR', 'GYR', 'KYR', 'AU', '°C', 'II', 'III', 'IV', 'VI', 'VII', 'VIII', 'IX', 'XI', 'XII'])
const PROPER = new Set(['EARTH', "EARTH'S", 'EARTHS', 'SUN', "SUN'S", 'SUNS', 'JUPITER', "JUPITER'S"])
const EDGE = /^([^\p{L}\p{N}°]*)(.*?)([^\p{L}\p{N}'’]*)$/u

function caseWord(word: string, pair: boolean): string {
  if ((word.length === 1 && (word !== 'A' || pair)) || /[\p{Ll}\d]/u.test(word) || KEEP.has(word)) {
    return word
  }
  if (PROPER.has(word)) {
    return word.charAt(0) + word.slice(1).toLowerCase()
  }
  return word.toLowerCase()
}

function caseToken(token: string, pair: boolean): string {
  const m = EDGE.exec(token)
  if (m === null || m[2] === '' || /[\p{Ll}\d]/u.test(m[2])) {
    return token
  }
  return m[1] + m[2].split('-').map((word) => caseWord(word, pair)).join('-') + m[3]
}

export function cardCase(line: string): string {
  if (!/\p{Lu}{2}/u.test(line)) {
    return line
  }
  const pair = /(^|[ ,·])B( |,|$)/.test(line)
  const out = line.split(' ').map((token) => caseToken(token, pair)).join(' ')
  const first = out.search(/\S/u)
  return first < 0 || !/\p{L}/u.test(out.charAt(first)) ? out : out.slice(0, first) + out.charAt(first).toUpperCase() + out.slice(first + 1)
}
