/* Dev only (LB-133 step 5): the surface level through `window.__lifeborn.city()`: its depth, the town marks on the globe (art pixels), the followed site and city, the night and the draw cost. */
export function installCityHooks(readout: () => unknown): void {
  const debugWindow = window as Window & { __lifeborn?: object }
  debugWindow.__lifeborn = Object.assign(debugWindow.__lifeborn ?? {}, { city: readout })
}
