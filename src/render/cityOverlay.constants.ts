/* The surface level's picture over the game canvas (LB-133 step 5): fixed over the whole view under the HUD (#ui comes later in the page), never taking the pointer, with a veil in the canvas's own night colour. */
export const CITY_OVERLAY_STYLE = {
  root: 'position:fixed;inset:0;overflow:hidden;pointer-events:none',
  veil: 'position:absolute;inset:0;background:#05060b;opacity:0',
  canvas: 'position:absolute;left:0;top:0;transform-origin:0 0;image-rendering:pixelated;opacity:0',
} as const
