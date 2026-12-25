/* The directions a surface can face, as a small table: flat, sixteen ways a wall can look, sixteen ways a roof can lean, eight ways a gentle slope can. The light is worked out once per direction, never per pixel. */
export const N_UP = 0
export const N_WALL = 1
export const WALL_WAYS = 16
export const N_ROOF = N_WALL + WALL_WAYS
export const N_SLOPE = N_ROOF + WALL_WAYS
export const SLOPE_WAYS = 8
export const NORMALS = N_SLOPE + SLOPE_WAYS

const TAU = Math.PI * 2
const nx = new Float32Array(NORMALS)
const ny = new Float32Array(NORMALS)
const nz = new Float32Array(NORMALS)
nz[N_UP] = 1

function fan(from: number, ways: number, lean: number): void {
  for (let k = 0; k < ways; k++) {
    const a = (k / ways) * TAU
    nx[from + k] = Math.cos(a) * Math.cos(lean)
    ny[from + k] = Math.sin(a) * Math.cos(lean)
    nz[from + k] = Math.sin(lean)
  }
}

fan(N_WALL, WALL_WAYS, 0)
fan(N_ROOF, WALL_WAYS, Math.PI / 4)
fan(N_SLOPE, SLOPE_WAYS, Math.PI * 0.34)

export const NX: Readonly<Float32Array> = nx
export const NY: Readonly<Float32Array> = ny
export const NZ: Readonly<Float32Array> = nz

const wayOf = (x: number, y: number, ways: number): number => (Math.round((Math.atan2(y, x) / TAU) * ways) + ways) % ways

export const wallFacing = (x: number, y: number): number => N_WALL + wayOf(x, y, WALL_WAYS)
export const roofLeaning = (x: number, y: number): number => N_ROOF + wayOf(x, y, WALL_WAYS)
export const slopeLeaning = (x: number, y: number): number => N_SLOPE + wayOf(x, y, SLOPE_WAYS)
