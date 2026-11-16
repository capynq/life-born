export class Camera {
  x = 0
  y = 0
  zoom = 1
  viewW = 0
  viewH = 0
  minZoom = 0.05
  maxZoom = 64

  setView(w: number, h: number): void {
    this.viewW = w
    this.viewH = h
  }

  worldToScreenX(wx: number): number {
    return (wx - this.x) * this.zoom + this.viewW / 2
  }

  worldToScreenY(wy: number): number {
    return (wy - this.y) * this.zoom + this.viewH / 2
  }

  screenToWorldX(sx: number): number {
    return (sx - this.viewW / 2) / this.zoom + this.x
  }

  screenToWorldY(sy: number): number {
    return (sy - this.viewH / 2) / this.zoom + this.y
  }

  zoomAt(sx: number, sy: number, factor: number): void {
    const wx = this.screenToWorldX(sx)
    const wy = this.screenToWorldY(sy)
    this.zoom = Math.min(this.maxZoom, Math.max(this.minZoom, this.zoom * factor))
    this.x = wx - (sx - this.viewW / 2) / this.zoom
    this.y = wy - (sy - this.viewH / 2) / this.zoom
  }

  panBy(dsx: number, dsy: number): void {
    this.x -= dsx / this.zoom
    this.y -= dsy / this.zoom
  }

  follow(wx: number, wy: number, rate: number, dt: number): void {
    const a = 1 - Math.exp(-rate * dt)
    this.x += (wx - this.x) * a
    this.y += (wy - this.y) * a
  }

  snapToPixels(): void {
    this.x = Math.round(this.x * this.zoom) / this.zoom
    this.y = Math.round(this.y * this.zoom) / this.zoom
  }
}
