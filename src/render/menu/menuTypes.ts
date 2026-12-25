/* One frame of a picture in the menu. The middle stands at (cx, cy); w and h are the window one sees it through. All in art pixels. */
export interface ScenePose {
  cx: number
  cy: number
  w: number
  h: number
  time: number
  /* 0 asleep, 1 awake under the pointer. */
  wake: number
}
