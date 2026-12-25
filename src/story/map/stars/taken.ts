/* What is painted on the picture already, as boxes: nothing is laid over it. */
export class Taken {
  private readonly boxes: number[] = []

  clear(): void {
    this.boxes.length = 0
  }

  /* Takes this much about a place if none of it is taken yet. */
  take(x: number, y: number, wide: number, high: number): boolean {
    const { boxes } = this
    const [x0, y0, x1, y1] = [x - wide / 2, y - high / 2, x + wide / 2, y + high / 2]
    for (let k = 0; k < boxes.length; k += 4) {
      if (x0 < boxes[k + 2] && x1 > boxes[k] && y0 < boxes[k + 3] && y1 > boxes[k + 1]) {
        return false
      }
    }
    boxes.push(x0, y0, x1, y1)
    return true
  }
}
