import { ART_SCALE, SPACE_COLOR } from './config'

function requireCanvas(id: string): HTMLCanvasElement {
  const element = document.getElementById(id)
  if (!(element instanceof HTMLCanvasElement)) {
    throw new Error(`Life-Born: canvas element with id "${id}" was not found`)
  }
  return element
}

function requireContext(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const context = canvas.getContext('2d')
  if (!context) {
    throw new Error('Life-Born: 2D rendering context is unavailable')
  }
  return context
}

function start(): void {
  const canvas: HTMLCanvasElement = requireCanvas('view')
  const context: CanvasRenderingContext2D = requireContext(canvas)

  const resize = (): void => {
    canvas.width = Math.ceil(window.innerWidth / ART_SCALE)
    canvas.height = Math.ceil(window.innerHeight / ART_SCALE)
    context.imageSmoothingEnabled = false
    context.fillStyle = SPACE_COLOR
    context.fillRect(0, 0, canvas.width, canvas.height)
  }

  resize()
  window.addEventListener('resize', resize)
}

start()
