export type IconName =
  | 'play'
  | 'pause'
  | 'slower'
  | 'faster'
  | 'darkMatter'
  | 'zoomIn'
  | 'zoomOut'
  | 'reset'
  | 'help'
  | 'follow'
  | 'close'

const GLYPHS: Readonly<Record<IconName, readonly string[]>> = {
  play: ['........', '..#.....', '..##....', '..###...', '..####..', '..###...', '..##....', '..#.....'],
  pause: ['........', '.##.##..', '.##.##..', '.##.##..', '.##.##..', '.##.##..', '.##.##..', '........'],
  slower: ['........', '..#..#..', '.#..#...', '#..#....', '.#..#...', '..#..#..', '........', '........'],
  faster: ['........', '..#..#..', '...#..#.', '....#..#', '...#..#.', '..#..#..', '........', '........'],
  darkMatter: ['..####..', '.#....#.', '#......#', '#......#', '#......#', '#......#', '.#....#.', '..####..'],
  zoomIn: ['.###....', '#.#.#...', '#####...', '#.#.#...', '.###....', '.....#..', '......#.', '.......#'],
  zoomOut: ['.###....', '#...#...', '#####...', '#...#...', '.###....', '.....#..', '......#.', '.......#'],
  reset: ['##....##', '#......#', '........', '........', '........', '........', '#......#', '##....##'],
  help: ['..####..', '.#....#.', '......#.', '.....#..', '...##...', '........', '...##...', '........'],
  follow: ['..####..', '.#....#.', '#......#', '#..##..#', '#......#', '.#....#.', '..####..', '........'],
  close: ['........', '.#....#.', '..#..#..', '...##...', '...##...', '..#..#..', '.#....#.', '........'],
}

export function iconPath(name: IconName): string {
  const rows = GLYPHS[name]
  let d = ''
  for (let y = 0; y < rows.length; y++) {
    const row = rows[y]
    let x = 0
    while (x < row.length) {
      if (row[x] !== '#') {
        x++
        continue
      }
      const start = x
      while (x < row.length && row[x] === '#') {
        x++
      }
      const run = x - start
      d += `M${start} ${y}h${run}v1h-${run}z`
    }
  }
  return d
}

export function iconSvg(name: IconName): string {
  return `<svg viewBox="0 0 8 8" width="16" height="16" shape-rendering="crispEdges" fill="currentColor" aria-hidden="true" focusable="false"><path d="${iconPath(name)}"/></svg>`
}
