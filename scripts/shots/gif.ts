import { execFileSync } from 'node:child_process'
import { rmSync, statSync, writeFileSync } from 'node:fs'
import { GIF_MAX_BYTES, GIF_STEPS, GIF_WIDTHS } from './shots.constants'

export interface FilmFrames {
  files: string[]
  /* Seconds each picture stands. */
  seconds: number[]
}

export interface GifAttempt {
  width: number
  step: number
}

/* Best first: the picture narrows twice for each halving of the frame rate. */
export function gifAttempts(sourceWidth: number): GifAttempt[] {
  const widths = [...new Set(GIF_WIDTHS.map((w) => Math.min(w, sourceWidth)))]
  return GIF_STEPS.flatMap((step, s) => widths.map((width, w) => ({ width, step, cost: w + 2 * s })))
    .sort((a, b) => a.cost - b.cost || a.step - b.step)
    .map(({ width, step }) => ({ width, step }))
}

export function thinned(film: FilmFrames, step: number): FilmFrames {
  const out: FilmFrames = { files: [], seconds: [] }
  for (let i = 0; i < film.files.length; i += step) {
    out.files.push(film.files[i])
    out.seconds.push(film.seconds.slice(i, i + step).reduce((a, b) => a + b, 0))
  }
  return out
}

export function concatList(film: FilmFrames): string {
  const quoted = (file: string): string => `file '${file.replace(/'/g, "'\\''")}'`
  const rows = film.files.map((file, i) => `${quoted(file)}\nduration ${film.seconds[i].toFixed(3)}`)
  return `ffconcat version 1.0\n${rows.join('\n')}\n${quoted(film.files[film.files.length - 1])}\n`
}

/* Writes the film as a gif under the size limit, the before one (if any) on its left. Returns its size, or null when no attempt got under. */
export function writeGif(target: string, after: FilmFrames, before: FilmFrames | null, sourceWidth: number): number | null {
  const lists: string[] = []
  const sides = before === null ? [after] : [before, after]
  let kept = false
  try {
    for (const { width, step } of gifAttempts(sourceWidth * sides.length)) {
      const inputs = sides.flatMap((side, i) => {
        const list = `${target}.${i}.txt`
        lists[i] = list
        writeFileSync(list, concatList(thinned(side, step)))
        return ['-f', 'concat', '-safe', '0', '-i', list]
      })
      const joined = sides.length === 2 ? '[0:v]pad=iw+4:ih:0:0:color=0xffd35a[l];[l][1:v]hstack,' : ''
      const filter = `${joined}scale=${width}:-1:flags=neighbor,split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=3:diff_mode=rectangle`
      execFileSync('ffmpeg', ['-y', '-v', 'error', ...inputs, '-filter_complex', filter, '-fps_mode', 'vfr', '-loop', '0', target], { stdio: ['ignore', 'inherit', 'inherit'] })
      const size = statSync(target).size
      if (size <= GIF_MAX_BYTES) {
        kept = true
        return size
      }
    }
    return null
  } finally {
    if (!kept) {
      rmSync(target, { force: true })
    }
    for (const list of lists) {
      rmSync(list, { force: true })
    }
  }
}
