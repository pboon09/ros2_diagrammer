import { HEIGHT, WIDTH } from "../types.ts";
import type { Point } from "./world.ts";

export const CELL = 5;
export const COLS = Math.ceil(WIDTH / CELL);
export const ROWS = Math.ceil(HEIGHT / CELL);

export const UNKNOWN = 0;
export const FREE = 1;
export const OCCUPIED = 2;

export function createGrid() {
  return { state: new Uint8Array(COLS * ROWS), seen: new Float32Array(COLS * ROWS) };
}

export type Grid = ReturnType<typeof createGrid>;

const index = (x: number, y: number) => {
  const c = Math.floor(x / CELL);
  const r = Math.floor(y / CELL);
  if (c < 0 || r < 0 || c >= COLS || r >= ROWS) return -1;
  return r * COLS + c;
};

export function integrateRay(grid: Grid, origin: Point, angle: number, distance: number, hit: boolean, now: number) {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  for (let s = 0; s < distance - CELL * 0.5; s += CELL * 0.7) {
    const i = index(origin.x + cos * s, origin.y + sin * s);
    if (i >= 0 && grid.state[i] === UNKNOWN) {
      grid.state[i] = FREE;
      grid.seen[i] = now;
    }
  }
  if (hit) {
    const i = index(origin.x + cos * (distance + 1), origin.y + sin * (distance + 1));
    if (i >= 0 && grid.state[i] !== OCCUPIED) {
      grid.state[i] = OCCUPIED;
      grid.seen[i] = now;
    }
  }
}
