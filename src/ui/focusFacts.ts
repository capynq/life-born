import { capitalise } from './sentence'

const SIZE_WORDS = /^(Giant|Standard|Dwarf)\s+/

export function plainFact(text: string): string {
  return capitalise(text.replace(/^(Age|Type|Temp|Radius)\s+/, '').trim())
}

function firstSegment(text: string): string {
  return text.split(' · ')[0]
}

export function starFact(kind: string | undefined, planets: number, age: string): string {
  const kindPart = kind === undefined ? '' : plainFact(firstSegment(kind))
  const planetPart = planets > 0 ? (planets === 1 ? '1 planet' : `${planets} planets`) : ''
  return [planets > 0 ? planetPart : kindPart, age].filter((part) => part !== '').join(' · ')
}

export function planetFact(lines: { cls: string; temp: string }): string {
  const kelvin = /\d+ K/.exec(lines.temp)
  return [plainFact(firstSegment(lines.cls)), kelvin === null ? '' : kelvin[0]].filter((part) => part !== '').join(' · ')
}

export function moonFact(lines: { type: string; size: string }): string {
  const radius = /[\d.]+ Earth/.exec(lines.size)
  return [plainFact(firstSegment(lines.type)), radius === null ? '' : radius[0]].filter((part) => part !== '').join(' · ')
}

export function galaxyFact(lines: { type: string; members: string }): string {
  const shape = capitalise(plainFact(firstSegment(lines.type)).replace(SIZE_WORDS, ''))
  return [shape, plainFact(firstSegment(lines.members))].filter((part) => part !== '').join(' · ')
}
