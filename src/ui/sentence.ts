export function capitalise(text: string): string {
  return text === '' ? text : text.charAt(0).toUpperCase() + text.slice(1)
}

export function lowerFirst(text: string): string {
  return text === '' ? text : text.charAt(0).toLowerCase() + text.slice(1)
}
