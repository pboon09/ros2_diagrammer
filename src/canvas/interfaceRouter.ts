import type { Vec2 } from "../model/types.js";

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type LinkEnd =
  | { kind: "row"; node: string; y: number; side?: "left" | "right"; prefer?: "left" | "right" }
  | { kind: "junction"; id: string };

export interface Link {
  id: string;
  net: string;
  source: LinkEnd;
  target: LinkEnd;
  route?: Vec2[];
}

interface RoutedLink {
  points: Vec2[];
  anchor: Vec2 | null;
  manual: boolean;
}

export interface Routing {
  links: Map<string, RoutedLink>;
  junctions: Map<string, Vec2>;
}

const MARGIN = 18;
const BEND = 48;
const GAP = 7;
const SHARED = 0.35;
const FOREIGN = 0.8;
const JUNCTION_Y_WEIGHT = 1.5;

const RIGHT = 0;
const LEFT = 1;
const DOWN = 2;
const UP = 3;
const OPPOSITE = [LEFT, RIGHT, UP, DOWN];
const DX = [1, -1, 0, 0];
const DY = [0, 0, 1, -1];

const key = (v: number) => Math.round(v * 2) / 2;

function uniqueSorted(values: number[]) {
  return [...new Set(values.map(key))].sort((a, b) => a - b);
}

function midpoints(values: number[]) {
  const sorted = uniqueSorted(values);
  const out: number[] = [];
  for (let i = 0; i < sorted.length - 1; i += 1) out.push((sorted[i]! + sorted[i + 1]!) / 2);
  return out;
}

class Heap {
  private items: [number, number][] = [];
  get size() {
    return this.items.length;
  }
  push(cost: number, state: number) {
    const items = this.items;
    items.push([cost, state]);
    let i = items.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (items[parent]![0] <= items[i]![0]) break;
      [items[parent], items[i]] = [items[i]!, items[parent]!];
      i = parent;
    }
  }
  pop(): [number, number] {
    const items = this.items;
    const top = items[0]!;
    const last = items.pop()!;
    if (items.length > 0) {
      items[0] = last;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1;
        const r = l + 1;
        let m = i;
        if (l < items.length && items[l]![0] < items[m]![0]) m = l;
        if (r < items.length && items[r]![0] < items[m]![0]) m = r;
        if (m === i) break;
        [items[m], items[i]] = [items[i]!, items[m]!];
        i = m;
      }
    }
    return top;
  }
}

class Grid {
  xs: number[];
  ys: number[];
  blocked: Uint8Array;
  hBlocked: Uint8Array;
  vBlocked: Uint8Array;
  usage = new Map<number, Set<string>>();

  constructor(boxes: Box[], extraYs: number[], extraXs: number[] = []) {
    const edgesX = boxes.flatMap((b) => [b.x, b.x + b.w]);
    const edgesY = boxes.flatMap((b) => [b.y, b.y + b.h]);
    this.xs = uniqueSorted([
      ...boxes.flatMap((b) => [b.x - MARGIN, b.x + b.w + MARGIN]),
      ...midpoints(edgesX),
      ...extraXs,
    ]);
    this.ys = uniqueSorted([
      ...boxes.flatMap((b) => [b.y - MARGIN, b.y + b.h + MARGIN]),
      ...midpoints(edgesY),
      ...extraYs,
    ]);
    const nx = this.xs.length;
    const ny = this.ys.length;
    const inside = (x: number, y: number) =>
      boxes.some(
        (b) => x > b.x - MARGIN + 0.5 && x < b.x + b.w + MARGIN - 0.5 && y > b.y - MARGIN + 0.5 && y < b.y + b.h + MARGIN - 0.5,
      );
    this.blocked = new Uint8Array(nx * ny);
    this.hBlocked = new Uint8Array(nx * ny);
    this.vBlocked = new Uint8Array(nx * ny);
    for (let i = 0; i < nx; i += 1) {
      for (let j = 0; j < ny; j += 1) {
        const x = this.xs[i]!;
        const y = this.ys[j]!;
        const at = i * ny + j;
        this.blocked[at] = inside(x, y) ? 1 : 0;
        if (i < nx - 1) this.hBlocked[at] = inside((x + this.xs[i + 1]!) / 2, y) ? 1 : 0;
        if (j < ny - 1) this.vBlocked[at] = inside(x, (y + this.ys[j + 1]!) / 2) ? 1 : 0;
      }
    }
  }

  indexX(x: number) {
    return this.xs.indexOf(key(x));
  }
  indexY(y: number) {
    return this.ys.indexOf(key(y));
  }

  segmentKey(i: number, j: number, dir: number) {
    const horizontal = dir === RIGHT || dir === LEFT;
    const ai = dir === LEFT ? i - 1 : i;
    const aj = dir === UP ? j - 1 : j;
    return (ai * this.ys.length + aj) * 2 + (horizontal ? 0 : 1);
  }

  open(i: number, j: number, dir: number) {
    const ny = this.ys.length;
    const ni = i + DX[dir]!;
    const nj = j + DY[dir]!;
    if (ni < 0 || nj < 0 || ni >= this.xs.length || nj >= ny) return false;
    if (this.blocked[ni * ny + nj]) return false;
    if (dir === RIGHT) return !this.hBlocked[i * ny + j];
    if (dir === LEFT) return !this.hBlocked[ni * ny + nj];
    if (dir === DOWN) return !this.vBlocked[i * ny + j];
    return !this.vBlocked[ni * ny + nj];
  }

  search(
    starts: { i: number; j: number; dir: number }[],
    ends: { i: number; j: number; into: number }[],
    net: string,
  ): { i: number; j: number }[] | null {
    const ny = this.ys.length;
    const total = this.xs.length * ny * 4;
    const cost = new Float64Array(total).fill(Infinity);
    const prev = new Int32Array(total).fill(-1);
    const endAt = new Map<number, number>();
    for (const end of ends) endAt.set(end.i * ny + end.j, end.into);
    const heap = new Heap();
    const DONE_BASE = total;
    for (const s of starts) {
      const state = (s.i * ny + s.j) * 4 + s.dir;
      cost[state] = 0;
      heap.push(0, state);
    }
    let bestDone = -1;
    let bestCost = Infinity;
    while (heap.size > 0) {
      const [c, state] = heap.pop();
      if (state >= DONE_BASE) {
        bestDone = state - DONE_BASE;
        break;
      }
      if (c > cost[state]!) continue;
      const cell = state >> 2;
      const dir = state & 3;
      const i = Math.floor(cell / ny);
      const j = cell % ny;
      const into = endAt.get(cell);
      if (into !== undefined && (into < 0 || dir !== OPPOSITE[into])) {
        const finish = c + (into < 0 || dir === into ? 0 : BEND);
        if (finish < bestCost) {
          bestCost = finish;
          heap.push(finish, DONE_BASE + state);
        }
      }
      for (let nd = 0; nd < 4; nd += 1) {
        if (nd === OPPOSITE[dir]) continue;
        if (!this.open(i, j, nd)) continue;
        const ni = i + DX[nd]!;
        const nj = j + DY[nd]!;
        const length = Math.abs(this.xs[ni]! - this.xs[i]!) + Math.abs(this.ys[nj]! - this.ys[j]!);
        const users = this.usage.get(this.segmentKey(i, j, nd));
        const factor = users ? (users.has(net) ? SHARED : 1 + FOREIGN * users.size) : 1;
        const next = (ni * ny + nj) * 4 + nd;
        const nc = c + length * factor + (nd === dir ? 0 : BEND);
        if (nc < cost[next]!) {
          cost[next] = nc;
          prev[next] = state;
          heap.push(nc, next);
        }
      }
    }
    if (bestDone < 0) return null;
    const cells: { i: number; j: number }[] = [];
    for (let s = bestDone; s >= 0; s = prev[s]!) {
      const cell = s >> 2;
      cells.push({ i: Math.floor(cell / ny), j: cell % ny });
    }
    cells.reverse();
    for (let k = 0; k < cells.length - 1; k += 1) {
      const a = cells[k]!;
      const b = cells[k + 1]!;
      const dir = b.i > a.i ? RIGHT : b.i < a.i ? LEFT : b.j > a.j ? DOWN : UP;
      const segment = this.segmentKey(a.i, a.j, dir);
      const users = this.usage.get(segment) ?? new Set<string>();
      users.add(net);
      this.usage.set(segment, users);
    }
    return cells;
  }
}

export function compress(points: Vec2[]): Vec2[] {
  const out: Vec2[] = [];
  for (const p of points) {
    const last = out[out.length - 1];
    if (last && Math.abs(last.x - p.x) < 0.01 && Math.abs(last.y - p.y) < 0.01) continue;
    const before = out[out.length - 2];
    if (
      last &&
      before &&
      ((Math.abs(before.x - last.x) < 0.01 && Math.abs(last.x - p.x) < 0.01) ||
        (Math.abs(before.y - last.y) < 0.01 && Math.abs(last.y - p.y) < 0.01))
    ) {
      out[out.length - 1] = p;
      continue;
    }
    out.push(p);
  }
  return out;
}

function fallback(a: Box, ay: number, b: Box, by: number): Vec2[] {
  const rightward = a.x + a.w / 2 <= b.x + b.w / 2;
  const sx = rightward ? a.x + a.w : a.x;
  const tx = rightward ? b.x : b.x + b.w;
  const mid = (sx + tx) / 2;
  return compress([{ x: sx, y: ay }, { x: mid, y: ay }, { x: mid, y: by }, { x: tx, y: by }]);
}

interface Lane {
  net: string;
  value: number;
  from: number;
  to: number;
  ends: { at: number; sign: number }[];
  refs: { points: Vec2[]; index: number }[];
}

function separate(routes: { net: string; points: Vec2[] }[], axis: "x" | "y") {
  const along = axis === "x" ? "y" : "x";
  const lanes = new Map<string, Lane[]>();
  for (const route of routes) {
    const p = route.points;
    for (let k = 1; k < p.length - 2; k += 1) {
      const a = p[k]!;
      const b = p[k + 1]!;
      if (Math.abs(a[axis] - b[axis]) > 0.01) continue;
      const value = key(a[axis]);
      const from = Math.min(a[along], b[along]);
      const to = Math.max(a[along], b[along]);
      const ends = [
        { at: a[along], sign: Math.sign(p[k - 1]![axis] - a[axis]) },
        { at: b[along], sign: Math.sign(p[k + 2]![axis] - b[axis]) },
      ];
      const list = lanes.get(String(value)) ?? [];
      const mine = list.find((l) => l.net === route.net && l.from <= to && from <= l.to);
      if (mine) {
        mine.from = Math.min(mine.from, from);
        mine.to = Math.max(mine.to, to);
        mine.ends.push(...ends);
        mine.refs.push({ points: p, index: k });
      } else {
        list.push({ net: route.net, value, from, to, ends, refs: [{ points: p, index: k }] });
      }
      lanes.set(String(value), list);
    }
  }

  const crossings = (low: Lane, high: Lane) => {
    let n = 0;
    for (const e of high.ends) if (e.sign < 0 && e.at > low.from && e.at < low.to) n += 1;
    for (const e of low.ends) if (e.sign > 0 && e.at > high.from && e.at < high.to) n += 1;
    return n;
  };

  for (const list of lanes.values()) {
    list.sort((a, b) => a.from - b.from);
    const clusters: Lane[][] = [];
    let reach = -Infinity;
    for (const lane of list) {
      if (lane.from < reach && clusters.length) clusters[clusters.length - 1]!.push(lane);
      else clusters.push([lane]);
      reach = Math.max(reach, lane.to);
    }
    for (const cluster of clusters) {
      if (cluster.length < 2) continue;
      cluster.sort((a, b) => crossings(a, b) - crossings(b, a) || a.from - b.from);
      cluster.forEach((lane, index) => {
        const shift = (index - (cluster.length - 1) / 2) * GAP;
        for (const ref of lane.refs) {
          ref.points[ref.index] = { ...ref.points[ref.index]!, [axis]: lane.value + shift };
          ref.points[ref.index + 1] = { ...ref.points[ref.index + 1]!, [axis]: lane.value + shift };
        }
      });
    }
  }
}

type Axis = "h" | "v";

function axisOf(a: Vec2, b: Vec2): Axis {
  return Math.abs(a.x - b.x) < 0.5 ? "v" : "h";
}

function snapEnd(point: Vec2, end: Vec2, axis: Axis): Vec2 {
  return axis === "h" ? { ...point, y: end.y } : { ...point, x: end.x };
}

function manualRoute(
  route: Vec2[],
  source: LinkEnd,
  target: LinkEnd,
  start: (gridX: number) => Vec2 | null,
  finish: (gridX: number) => Vec2 | null,
): Vec2[] | null {
  const n = route.length;
  if (n === 0) return null;
  if (n === 1 && source.kind === "row" && target.kind === "row") return null;
  const flip = (axis: Axis): Axis => (axis === "h" ? "v" : "h");
  const inner = route.slice(1).map((p, i) => axisOf(route[i]!, p));
  const firstAxis: Axis =
    source.kind === "row" ? "h" : inner.length ? flip(inner[0]!) : target.kind === "row" ? "v" : "h";
  const lastAxis: Axis =
    target.kind === "row" ? "h" : inner.length ? flip(inner[inner.length - 1]!) : flip(firstAxis);
  const s = start(route[0]!.x);
  const e = finish(route[n - 1]!.x);
  if (!s || !e) return null;
  const points = route.map((p) => ({ ...p }));
  points[0] = snapEnd(points[0]!, s, firstAxis);
  points[n - 1] = snapEnd(points[n - 1]!, e, lastAxis);
  return compress([s, ...points, e]);
}

export function routeLinks(boxes: Map<string, Box>, links: Link[]): Routing {
  const routing: Routing = { links: new Map(), junctions: new Map() };
  const hasEnd = (end: LinkEnd) => end.kind === "junction" || boxes.has(end.node);
  const usable = links.filter((l) => hasEnd(l.source) && hasEnd(l.target));
  if (usable.length === 0) return routing;

  const rowsOf = new Map<string, { box: Box; y: number; outgoing: boolean }[]>();
  for (const link of usable) {
    for (const [end, other, outgoing] of [
      [link.source, link.target, true],
      [link.target, link.source, false],
    ] as const) {
      if (end.kind !== "junction" || other.kind !== "row") continue;
      const list = rowsOf.get(end.id) ?? [];
      list.push({ box: boxes.get(other.node)!, y: other.y, outgoing: !outgoing });
      rowsOf.set(end.id, list);
    }
  }
  const wanted = new Map<string, Vec2>();
  for (const [id, rows] of rowsOf) {
    const from = rows.filter((r) => r.outgoing);
    const to = rows.filter((r) => !r.outgoing);
    const mean = (values: number[]) => values.reduce((a, b) => a + b, 0) / Math.max(1, values.length);
    const fromX = mean(from.map((r) => r.box.x + r.box.w));
    const toX = mean(to.map((r) => r.box.x));
    wanted.set(id, { x: key((fromX + toX) / 2), y: key(mean(rows.map((r) => r.y))) });
  }

  const rowYs = usable.flatMap((l) => [l.source, l.target]).flatMap((e) => (e.kind === "row" ? [e.y] : []));
  const grid = new Grid([...boxes.values()], [...rowYs, ...[...wanted.values()].map((p) => p.y)], [...wanted.values()].map((p) => p.x));
  const ny = grid.ys.length;

  for (const [id, want] of wanted) {
    let best = -1;
    let bestDistance = Infinity;
    for (let i = 0; i < grid.xs.length; i += 1) {
      for (let j = 0; j < ny; j += 1) {
        if (grid.blocked[i * ny + j]) continue;
        const d = Math.abs(grid.xs[i]! - want.x) + Math.abs(grid.ys[j]! - want.y) * JUNCTION_Y_WEIGHT;
        if (d < bestDistance) {
          bestDistance = d;
          best = i * ny + j;
        }
      }
    }
    if (best >= 0) routing.junctions.set(id, { x: grid.xs[Math.floor(best / ny)]!, y: grid.ys[best % ny]! });
  }

  const pointOf = (end: LinkEnd): Vec2 | null => {
    if (end.kind === "junction") return routing.junctions.get(end.id) ?? null;
    const b = boxes.get(end.node)!;
    return { x: b.x + b.w / 2, y: end.y };
  };
  const ordered = [...usable].sort((a, b) => {
    const span = (l: Link) => {
      const p = pointOf(l.source);
      const q = pointOf(l.target);
      return p && q ? Math.abs(p.x - q.x) + Math.abs(p.y - q.y) : 0;
    };
    return span(a) - span(b);
  });

  const free = (p: { i: number; j: number }) => p.i >= 0 && p.j >= 0 && !grid.blocked[p.i * ny + p.j];
  const startsOf = (end: LinkEnd) => {
    if (end.kind === "junction") {
      const j = routing.junctions.get(end.id);
      if (!j) return [];
      const i = grid.indexX(j.x);
      const jj = grid.indexY(j.y);
      return [RIGHT, LEFT, DOWN, UP].map((dir) => ({ i, j: jj, dir }));
    }
    const b = boxes.get(end.node)!;
    const j = grid.indexY(end.y);
    return [
      { i: grid.indexX(b.x + b.w + MARGIN), j, dir: RIGHT, side: "right" },
      { i: grid.indexX(b.x - MARGIN), j, dir: LEFT, side: "left" },
    ]
      .filter((p) => !end.side || p.side === end.side)
      .filter(free)
      .filter((p, _, all) => !end.prefer || !all.some((q) => q.side === end.prefer) || p.side === end.prefer);
  };
  const endsOf = (end: LinkEnd) => {
    if (end.kind === "junction") {
      const j = routing.junctions.get(end.id);
      return j ? [{ i: grid.indexX(j.x), j: grid.indexY(j.y), into: -1 }] : [];
    }
    const b = boxes.get(end.node)!;
    const j = grid.indexY(end.y);
    return [
      { i: grid.indexX(b.x - MARGIN), j, into: RIGHT, side: "left" },
      { i: grid.indexX(b.x + b.w + MARGIN), j, into: LEFT, side: "right" },
    ]
      .filter((p) => !end.side || p.side === end.side)
      .filter(free)
      .filter((p, _, all) => !end.prefer || !all.some((q) => q.side === end.prefer) || p.side === end.prefer);
  };
  const edgeX = (end: LinkEnd, gridX: number) => {
    if (end.kind === "junction") return null;
    const b = boxes.get(end.node)!;
    return gridX > b.x + b.w / 2 ? b.x + b.w : b.x;
  };

  const anchorOf = (link: Link): Vec2 | null => {
    const end = link.source.kind === "row" ? link.source : link.target.kind === "row" ? link.target : null;
    if (!end || end.kind !== "row") return null;
    const box = boxes.get(end.node)!;
    return { x: box.x, y: box.y };
  };
  const rowPoint = (end: LinkEnd, gridX: number): Vec2 | null => {
    if (end.kind === "junction") return routing.junctions.get(end.id) ?? null;
    const b = boxes.get(end.node)!;
    const right = end.side ? end.side === "right" : gridX > b.x + b.w / 2;
    return { x: right ? b.x + b.w : b.x, y: end.y };
  };

  const routes: { net: string; points: Vec2[] }[] = [];
  for (const link of ordered) {
    const anchor = anchorOf(link);
    if (link.route && link.route.length) {
      const points = manualRoute(
        link.route,
        link.source,
        link.target,
        (x) => rowPoint(link.source, x),
        (x) => rowPoint(link.target, x),
      );
      if (points) {
        routing.links.set(link.id, { points, anchor, manual: true });
        continue;
      }
    }
    const starts = startsOf(link.source);
    const ends = endsOf(link.target);
    const cells = starts.length && ends.length ? grid.search(starts, ends, link.net) : null;
    if (!cells || cells.length === 0) {
      const a = pointOf(link.source);
      const b = pointOf(link.target);
      if (!a || !b) continue;
      const points =
        link.source.kind === "row" && link.target.kind === "row"
          ? fallback(boxes.get(link.source.node)!, link.source.y, boxes.get(link.target.node)!, link.target.y)
          : compress([a, { x: b.x, y: a.y }, b]);
      routing.links.set(link.id, { points, anchor, manual: false });
      continue;
    }
    const first = cells[0]!;
    const last = cells[cells.length - 1]!;
    const head = edgeX(link.source, grid.xs[first.i]!);
    const tail = edgeX(link.target, grid.xs[last.i]!);
    const points = compress([
      ...(head !== null && link.source.kind === "row" ? [{ x: head, y: link.source.y }] : []),
      ...cells.map((c) => ({ x: grid.xs[c.i]!, y: grid.ys[c.j]! })),
      ...(tail !== null && link.target.kind === "row" ? [{ x: tail, y: link.target.y }] : []),
    ]);
    routing.links.set(link.id, { points, anchor, manual: false });
    routes.push({ net: link.net, points });
  }

  separate(routes, "x");
  separate(routes, "y");
  return routing;
}
