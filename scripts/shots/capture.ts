import { writeFileSync } from 'node:fs'
import type { Page } from 'playwright-core'
import { pause, run, setZoom, type Aim } from './aim'
import { frames, sleep } from './page'
import type { Cell, Shot } from './plan'
import { BARE_CSS, BLANK_PIXELS, FILM_WALL_MS } from './shots.constants'

const clipOf = (shot: Shot): { clip?: { x: number; y: number; width: number; height: number } } =>
  shot.crop === null ? {} : { clip: { x: shot.crop[0], y: shot.crop[1], width: shot.crop[2], height: shot.crop[3] } }

/* A picture of one colour (the first pixel's, but for a handful) has nothing drawn on it. */
function isBlank(page: Page, png: Buffer): Promise<boolean> {
  return page.evaluate(async ({ b64, least }) => {
    const blob = new Blob([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], { type: 'image/png' })
    const image = await createImageBitmap(blob)
    const context = new OffscreenCanvas(image.width, image.height).getContext('2d')!
    context.drawImage(image, 0, 0)
    const data = context.getImageData(0, 0, image.width, image.height).data
    let other = 0
    for (let i = 4; i < data.length && other < least; i += 4) {
      if (data[i] !== data[0] || data[i + 1] !== data[1] || data[i + 2] !== data[2]) {
        other++
      }
    }
    return other < least
  }, { b64: png.toString('base64'), least: BLANK_PIXELS })
}

/* Writes the picture and checks the canvas alone is not blank. */
export async function picture(page: Page, shot: Shot, path: string, check = true): Promise<void> {
  if (shot.hud) {
    await page.screenshot({ path, ...clipOf(shot) })
    if (!check) {
      return
    }
  }
  const style = await page.addStyleTag({ content: BARE_CSS })
  await frames(page, 2)
  const bare = await page.screenshot(shot.hud ? {} : clipOf(shot))
  if (!shot.hud) {
    writeFileSync(path, bare)
  }
  await style.evaluate((node) => (node as Element).remove())
  if (check && (await isBlank(page, bare))) {
    throw new Error('the canvas is blank')
  }
}

/* A film with the clock running: a frame each 1/fps of wall time, or as fast as the browser gives them, each kept with the time it stood. */
export async function liveFilm(page: Page, shot: Shot, cell: Cell, stand: Aim, path: (frame: number) => string): Promise<{ files: string[]; seconds: number[] }> {
  const { fps, seconds } = shot.film!
  const count = Math.round(fps * seconds)
  const files: string[] = []
  const at: number[] = []
  const zooming = shot.film!.zoom !== null
  await setZoom(page, stand, cell.span)
  await run(page, shot.clock as number)
  const began = Date.now()
  for (let k = 0; k < count && Date.now() - began < FILM_WALL_MS; k++) {
    await sleep(Math.max(0, began + (k * 1000) / fps - Date.now()))
    if (zooming && k > 0) {
      await setZoom(page, stand, { ...cell.span, t: k / (count - 1) })
    }
    const file = path(k)
    at.push(Date.now())
    await picture(page, shot, file, k === 0)
    files.push(file)
  }
  await pause(page)
  if (files.length < count) {
    console.log(`  note: ${shot.name}: ${files.length} of ${count} frames within ${FILM_WALL_MS / 1000} s`)
  }
  return { files, seconds: at.map((time, i) => (i + 1 < at.length ? (at[i + 1] - time) / 1000 : 1 / fps)) }
}
