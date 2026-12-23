export const VIEW_ROOM = {
  /* A cover lower than this counts as none. */
  minCssPx: 40,
  easeMs: 250,
  /* The cover never takes more than this share of the view's height. */
  maxShare: 0.5,
  /* The cover assumed before any card has measured itself: the low card and its gap at UI scale 1. */
  firstCoverCss: 172,
  /* A card that is expected and has not measured itself by then is not coming. */
  expectMs: 500,
}
