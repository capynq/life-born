/* WorldLookup.starWorld for a test's stand-in lookup: a lone star, where the view has it. */
export function starWorld(id: number, view: { id?: ArrayLike<number>; count: number; x: ArrayLike<number>; y: ArrayLike<number> }, _time: number, out: { x: number; y: number }): boolean {
  for (let i = 0; i < view.count; i++) {
    if (view.id?.[i] === id) {
      out.x = view.x[i]
      out.y = view.y[i]
      return true
    }
  }
  return false
}
