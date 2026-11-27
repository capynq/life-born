/* The lab's event pictograms: 7 x 7 pixel glyphs (rows of seven bits) in one colour each. The globe stamps them where an event is happening and the legend shows the same pictures, so a viewer learns them by sight. */
export interface Icon {
  key: string
  label: string
  rgb: readonly [number, number, number]
  rows: readonly number[]
}

function rows(art: readonly string[]): number[] {
  return art.map((line) => [...line].reduce((v, ch) => (v << 1) | (ch === '#' ? 1 : 0), 0))
}

export const ICONS = {
  war: { key: 'war', label: 'War front', rgb: [240, 60, 44], rows: rows(['#.....#', '.#...#.', '..#.#..', '...#...', '..#.#..', '##...##', '##...##']) },
  plague: { key: 'plague', label: 'Plague', rgb: [196, 236, 70], rows: rows(['..###..', '.#####.', '#.#.#.#', '#######', '.##.##.', '..###..', '..#.#..']) },
  famine: { key: 'famine', label: 'Famine', rgb: [214, 150, 58], rows: rows(['.#.....', '..#..#.', '..#.#..', '...#...', '..##...', '.#.#...', '#######']) },
  union: { key: 'union', label: 'Union', rgb: [150, 206, 255], rows: rows(['.......', '.##.##.', '#..#..#', '#..#..#', '#..#..#', '.##.##.', '.......']) },
  breakup: { key: 'breakup', label: 'Break-up', rgb: [255, 128, 206], rows: rows(['###.###', '###.###', '##..###', '##.####', '##..###', '###.###', '###.###']) },
  fall: { key: 'fall', label: 'The Fall', rgb: [190, 178, 164], rows: rows(['#######', '.#.#.#.', '.#.#...', '.#.#.#.', '.#...#.', '.#.#.#.', '###.###']) },
  rise: { key: 'rise', label: 'New country', rgb: [128, 236, 150], rows: rows(['...#...', '.#.#.#.', '..###..', '...#...', '...#...', '..###..', '.#####.']) },
  ruin: { key: 'ruin', label: 'Ruin', rgb: [160, 150, 138], rows: rows(['.......', '.#...#.', '..#.#..', '...#...', '..#.#..', '.#...#.', '.......']) },
} as const satisfies Record<string, Icon>

export type IconKey = keyof typeof ICONS

/* Draws an icon into a 2D canvas at pixel size `px`, with a dark one-pixel halo so it reads on any ground. */
export function drawIcon(ctx: CanvasRenderingContext2D, icon: Icon, x: number, y: number, px: number, dim = false): void {
  ctx.fillStyle = 'rgba(6, 8, 14, 0.85)'
  for (let j = 0; j < 7; j++) {
    for (let i = 0; i < 7; i++) {
      if ((icon.rows[j] >> (6 - i)) & 1) {
        ctx.fillRect(x + (i - 1) * px, y + (j - 1) * px, px * 3, px * 3)
      }
    }
  }
  const [r, g, b] = icon.rgb
  ctx.fillStyle = dim ? `rgba(${r}, ${g}, ${b}, 0.35)` : `rgb(${r}, ${g}, ${b})`
  for (let j = 0; j < 7; j++) {
    for (let i = 0; i < 7; i++) {
      if ((icon.rows[j] >> (6 - i)) & 1) {
        ctx.fillRect(x + i * px, y + j * px, px, px)
      }
    }
  }
}
