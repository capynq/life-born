export function lowerFact(text: string): string {
  return text
    .replace(/^(AGE|TYPE|TEMP|RADIUS)\s+/, '')
    .toLowerCase()
    .trim()
}

function firstSegment(text: string): string {
  return text.split(' · ')[0]
}

function lastWord(text: string): string {
  const words = text.trim().split(' ')
  return words[words.length - 1]
}

export function starFact(kind: string | undefined, planets: number, age: string): string {
  const kindPart = kind === undefined ? '' : lowerFact(firstSegment(kind))
  const planetPart = planets > 0 ? (planets === 1 ? '1 planet' : `${planets} planets`) : ''
  return [planets > 0 ? planetPart : kindPart, age.toLowerCase()].filter((part) => part !== '').join(' · ')
}

export function planetFact(lines: { cls: string; temp: string }): string {
  const kelvin = /\d+ K/.exec(lines.temp)
  return [lowerFact(firstSegment(lines.cls)), kelvin === null ? '' : kelvin[0]].filter((part) => part !== '').join(' · ')
}

export function moonFact(lines: { type: string; size: string }): string {
  const radius = /[\d.]+ EARTH/i.exec(lines.size)
  return [lowerFact(firstSegment(lines.type)), radius === null ? '' : radius[0].toLowerCase()].filter((part) => part !== '').join(' · ')
}

export function galaxyFact(lines: { type: string; members: string }): string {
  return [lastWord(lowerFact(firstSegment(lines.type))), lowerFact(firstSegment(lines.members))].filter((part) => part !== '').join(' · ')
}
