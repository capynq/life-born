/* Dev only: the covered bottom edge through `window.__lifeborn.coverBottom(px)`, for tests and probes until a card sets it. */
export function installRoomHooks(room: { coverBottom(cssPx: number): void }): void {
  const debugWindow = window as Window & { __lifeborn?: object }
  debugWindow.__lifeborn = Object.assign(debugWindow.__lifeborn ?? {}, { coverBottom: (cssPx: number) => room.coverBottom(cssPx) })
}
