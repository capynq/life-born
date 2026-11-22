const SIZE_WORDS = /^(GIANT|STANDARD|DWARF)\s+/

export function plainFact(text: string): string {
  return text.replace(/^(AGE|TYPE|TEMP|RADIUS)\s+/, '').trim().toUpperCase()
}

function firstSegment(text: string): string {
  return text.split(' · ')[0]
}

export function starFact(kind: string | undefined, planets: number, age: string): string {
  const kindPart = kind === undefined ? '' : plainFact(firstSegment(kind))
  const planetPart = planets > 0 ? (planets === 1 ? '1 PLANET' : `${planets} PLANETS`) : ''
  return [planets > 0 ? planetPart : kindPart, age.toUpperCase()].filter((part) => part !== '').join(' · ')
}

export function planetFact(lines: { cls: string; temp: string }): string {
  const kelvin = /\d+ K/.exec(lines.temp)
  return [plainFact(firstSegment(lines.cls)), kelvin === null ? '' : kelvin[0]].filter((part) => part !== '').join(' · ')
}

export function moonFact(lines: { type: string; size: string }): string {
  const radius = /[\d.]+ EARTH/i.exec(lines.size)
  return [plainFact(firstSegment(lines.type)), radius === null ? '' : radius[0].toUpperCase()].filter((part) => part !== '').join(' · ')
}

export function galaxyFact(lines: { type: string; members: string }): string {
  const shape = plainFact(firstSegment(lines.type)).replace(SIZE_WORDS, '')
  return [shape, plainFact(firstSegment(lines.members))].filter((part) => part !== '').join(' · ')
}
