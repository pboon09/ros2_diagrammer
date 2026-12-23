import { clamp, easeInOut, easeOut, lerp, mulberry32, phase } from "./draw.ts";
import { easeOutBack } from "./fx.ts";
import { doneBadge, outline, ring, tech, type Tech } from "./tech.ts";
import { HEIGHT, WIDTH, type Frame, type Scene } from "./types.ts";

const DURATION = 4.4;
const TSTOP = 3.55;
const TSTART = 0.5;
const X_START = -95;
const X_END = 20;
const RANGE = 80;
const OMEGA = Math.PI * 2 * 1.9;
const FOCAL = 520;
const SCREEN_X = 280;
const SCREEN_Y = 160;
const BINS = 12;
const LID_X = -3;
const LID_Y0 = 27;
const LID_Y1 = 35;
const LID_BEAM = 31;
const WHEEL_R = 5.5;

interface Region {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  z0: number;
  z1: number;
}

const REGIONS: Region[] = [
  { x0: -33, x1: -9, y0: 0, y1: 24, z0: -43, z1: -27 },
  { x0: 30.5, x1: 38.5, y0: 0, y1: 20, z0: -27.5, z1: -20.5 },
];

function rgb(hex: string): [number, number, number] {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  const h = m ? m[1]! : "fd5e02";
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

function mix(a: string, b: string, k: number) {
  const x = rgb(a);
  const y = rgb(b);
  return `rgb(${Math.round(lerp(x[0], y[0], k))},${Math.round(lerp(x[1], y[1], k))},${Math.round(lerp(x[2], y[2], k))})`;
}

function carX(t: number) {
  return lerp(X_START, X_END, easeInOut(phase(t, TSTART, TSTOP)));
}

function buildTown() {
  const rnd = mulberry32(2024);
  const xs: number[] = [];
  const ys: number[] = [];
  const zs: number[] = [];
  const add = (x: number, y: number, z: number) => {
    xs.push(x);
    ys.push(y);
    zs.push(z);
  };
  const quad = (ox: number, oy: number, oz: number, ux: number, uy: number, uz: number, vx: number, vy: number, vz: number, n: number) => {
    for (let i = 0; i < n; i += 1) {
      const a = rnd();
      const b = rnd();
      add(ox + ux * a + vx * b, oy + uy * a + vy * b, oz + uz * a + vz * b);
    }
  };
  const line = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, step: number) => {
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0, z1 - z0) / step));
    for (let i = 0; i <= n; i += 1) {
      const k = i / n;
      add(lerp(x0, x1, k), lerp(y0, y1, k), lerp(z0, z1, k));
    }
  };
  const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, density: number, step: number) => {
    const w = x1 - x0;
    const h = y1 - y0;
    const d = z1 - z0;
    quad(x0, y0, z0, w, 0, 0, 0, h, 0, Math.round(w * h * density));
    quad(x0, y0, z1, w, 0, 0, 0, h, 0, Math.round(w * h * density));
    quad(x0, y0, z0, 0, 0, d, 0, h, 0, Math.round(d * h * density));
    quad(x1, y0, z0, 0, 0, d, 0, h, 0, Math.round(d * h * density));
    quad(x0, y1, z0, w, 0, 0, 0, 0, d, Math.round(w * d * density));
    for (const y of [y0, y1]) {
      for (const z of [z0, z1]) line(x0, y, z, x1, y, z, step);
      for (const x of [x0, x1]) line(x, y, z0, x, y, z1, step);
    }
    for (const x of [x0, x1]) for (const z of [z0, z1]) line(x, y0, z, x, y1, z, step);
  };
  const house = (x0: number, x1: number, z0: number, z1: number, wallH: number, roofH: number, doorAt: number) => {
    box(x0, x1, 0, wallH, z0, z1, 0.05, 3);
    const zc = (z0 + z1) / 2;
    const w = x1 - x0 + 4;
    quad(x0 - 2, wallH, z0 - 2, w, 0, 0, 0, roofH, zc - z0 + 2, Math.round(w * 22 * 0.1));
    quad(x0 - 2, wallH, z1 + 2, w, 0, 0, 0, roofH, zc - z1 - 2, Math.round(w * 22 * 0.1));
    line(x0 - 2, wallH + roofH, zc, x1 + 2, wallH + roofH, zc, 2.4);
    line(x0 - 2, wallH, z0 - 2, x1 + 2, wallH, z0 - 2, 3);
    line(x0 - 2, wallH, z1 + 2, x1 + 2, wallH, z1 + 2, 3);
    for (const x of [x0, x1]) {
      for (let i = 0; i < 26; i += 1) {
        const a = rnd();
        const b = rnd() * (1 - Math.abs(a - 0.5) * 2);
        add(x, wallH + b * roofH, lerp(z0, z1, a));
      }
    }
    const dx = x0 + (x1 - x0) * doorAt;
    line(dx - 2.5, 0, z0, dx - 2.5, 10, z0, 1.8);
    line(dx + 2.5, 0, z0, dx + 2.5, 10, z0, 1.8);
    line(dx - 2.5, 10, z0, dx + 2.5, 10, z0, 1.8);
    for (const wx of [x0 + (x1 - x0) * (doorAt > 0.5 ? 0.2 : 0.75), x0 + (x1 - x0) * (doorAt > 0.5 ? 0.38 : 0.9)]) {
      const wy = wallH * 0.55;
      line(wx - 3, wy - 3, z0, wx + 3, wy - 3, z0, 1.8);
      line(wx - 3, wy + 3, z0, wx + 3, wy + 3, z0, 1.8);
      line(wx - 3, wy - 3, z0, wx - 3, wy + 3, z0, 1.8);
      line(wx + 3, wy - 3, z0, wx + 3, wy + 3, z0, 1.8);
    }
  };
  const roundTree = (x: number, z: number, r: number, trunk: number) => {
    for (let y = 0; y <= trunk; y += 2) {
      add(x - 1.3, y, z);
      add(x + 1.3, y, z);
      add(x, y, z - 1.3);
      add(x, y, z + 1.3);
    }
    const cy = trunk + r * 0.7;
    const n = Math.round(4 * Math.PI * r * r * 0.1);
    for (let i = 0; i < n; i += 1) {
      const u = rnd() * 2 - 1;
      const a = rnd() * Math.PI * 2;
      const s = Math.sqrt(1 - u * u);
      add(x + Math.cos(a) * s * r, cy + u * r * 0.95, z + Math.sin(a) * s * r);
    }
  };
  const pine = (x: number, z: number, h: number, r: number) => {
    for (let y = 0; y <= 6; y += 2) {
      add(x - 1.2, y, z);
      add(x + 1.2, y, z);
    }
    for (const [base, hh, rr] of [[5, h * 0.62, r], [h * 0.38, h * 0.62, r * 0.7]] as const) {
      const n = Math.round(rr * hh * 0.5);
      for (let i = 0; i < n; i += 1) {
        const k = rnd();
        const a = rnd() * Math.PI * 2;
        const rad = rr * (1 - k);
        add(x + Math.cos(a) * rad, base + k * hh, z + Math.sin(a) * rad);
      }
      for (let i = 0; i < 12; i += 1) {
        const a = (i / 12) * Math.PI * 2;
        add(x + Math.cos(a) * rr, base, z + Math.sin(a) * rr);
      }
    }
  };
  const lamp = (x: number, z: number, towards: number) => {
    for (let y = 0; y <= 34; y += 1.8) {
      add(x - 0.9, y, z);
      add(x + 0.9, y, z);
    }
    line(x, 34, z, x, 34, z + towards * 10, 1.6);
    const hz = z + towards * 11;
    for (let i = 0; i < 34; i += 1) {
      const u = rnd() * 2 - 1;
      const a = rnd() * Math.PI * 2;
      const s = Math.sqrt(1 - u * u);
      add(x + Math.cos(a) * s * 3.4, 32.5 + u * 3.4, hz + Math.sin(a) * s * 3.4);
    }
    return { x, y: 32.5, z: hz };
  };

  house(-92, -62, 38, 64, 20, 16, 0.5);
  house(-42, -8, 40, 68, 24, 18, 0.3);
  house(14, 46, 38, 62, 18, 16, 0.7);
  house(66, 98, 40, 66, 26, 18, 0.4);
  roundTree(-52, 50, 8, 7);
  pine(3, 48, 34, 8);
  roundTree(56, 50, 9, 8);
  roundTree(-68, -36, 9, 8);
  pine(8, -48, 36, 9);
  roundTree(76, -40, 9, 8);
  pine(-102, -30, 30, 8);
  roundTree(112, 36, 8, 8);
  lamp(44, -26, 1);
  box(-32, -10, 0, 15, -42, -28, 0.1, 2.6);
  box(-27, -14, 15, 23, -40, -30, 0.1, 2.6);
  const cyl = (x: number, z: number, r: number, y0: number, y1: number, n: number) => {
    for (let i = 0; i < n; i += 1) {
      const a = rnd() * Math.PI * 2;
      add(x + Math.cos(a) * r, lerp(y0, y1, rnd()), z + Math.sin(a) * r);
    }
  };
  cyl(33, -24, 1.7, 0, 9, 14);
  cyl(36, -24, 1.7, 0, 9, 14);
  cyl(34.5, -24, 3.2, 9, 15, 26);
  cyl(34.5, -24, 2.1, 15, 19, 14);
  for (let x = -130; x <= 135; x += 3.6) {
    add(x, 0, -17.5);
    add(x, 0, 17.5);
  }
  for (let i = 0; i < 200; i += 1) {
    const x = lerp(-125, 130, rnd());
    const z = lerp(-95, 95, rnd());
    if (Math.abs(z) < 21) continue;
    add(x, 0, z);
  }
  return { xs, ys, zs };
}

function create(): Frame {
  const town = buildTown();
  const N = town.xs.length;
  const PX = new Float32Array(town.xs);
  const PY = new Float32Array(town.ys);
  const PZ = new Float32Array(town.zs);
  const TS = new Float32Array(N);
  const BIN = new Uint8Array(N);
  const dt = 1 / 120;
  const k0 = Math.ceil(TSTART / dt);
  const k1 = Math.floor(TSTOP / dt);
  const carAt = new Float32Array(k1 + 1);
  for (let k = 0; k <= k1; k += 1) carAt[k] = carX(k * dt);
  const half = (OMEGA * dt) / 2;
  for (let i = 0; i < N; i += 1) {
    const x = PX[i]!;
    const y = PY[i]!;
    const z = PZ[i]!;
    BIN[i] = Math.min(BINS - 1, Math.floor(clamp(y / 44) * BINS));
    let found = -1;
    for (let k = k0 + 2; k <= k1; k += 1) {
      const dx = x - carAt[k]!;
      if (dx * dx + z * z > RANGE * RANGE) continue;
      let d = Math.atan2(z, dx) - OMEGA * k * dt;
      d -= Math.round(d / (Math.PI * 2)) * Math.PI * 2;
      if (Math.abs(d) <= half) {
        found = k;
        break;
      }
    }
    if (found >= 0) TS[i] = found * dt;
    else TS[i] = TSTOP + 0.08 + (Math.hypot(x - X_END, z) / 190) * 0.62;
  }
  const detectAt = REGIONS.map((r) => {
    let first = TSTOP + 0.2;
    for (let i = 0; i < N; i += 1) {
      const x = PX[i]!;
      const y = PY[i]!;
      const z = PZ[i]!;
      if (x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1 && z >= r.z0 && z <= r.z1) first = Math.min(first, TS[i]!);
    }
    return first + 0.45;
  });
  const order = Array.from({ length: N }, (_, i) => i).sort((a, b) => BIN[a]! - BIN[b]! || a - b);
  const ORD = new Int32Array(order);
  const binStart = new Int32Array(BINS + 1);
  for (let i = 0; i < N; i += 1) binStart[BIN[i]! + 1]! += 1;
  for (let b = 0; b < BINS; b += 1) binStart[b + 1]! += binStart[b]!;
  const freshX = new Float32Array(N);
  const freshY = new Float32Array(N);
  const freshR = new Float32Array(N);
  const colorCache: Record<string, string[]> = {};

  let camX = 0;
  let camY = 0;
  let camZ = 0;
  let fX = 0;
  let fY = 0;
  let fZ = 0;
  let rX = 0;
  let rZ = 0;
  let uX = 0;
  let uY = 0;
  let uZ = 0;
  let sx = 0;
  let sy = 0;
  let ss = 0;

  const setCamera = (tx: number, dist: number) => {
    const o = Math.hypot(0.55, 0.42, 0.72);
    const ox = 0.55 / o;
    const oy = 0.42 / o;
    const oz = -0.72 / o;
    camX = tx + ox * dist;
    camY = 14 + oy * dist;
    camZ = 4 + oz * dist;
    fX = -ox;
    fY = -oy;
    fZ = -oz;
    const len = Math.hypot(fZ, fX);
    rX = fZ / len;
    rZ = -fX / len;
    uX = fY * rZ;
    uY = fZ * rX - fX * rZ;
    uZ = -fY * rX;
  };

  const proj = (x: number, y: number, z: number) => {
    const dx = x - camX;
    const dy = y - camY;
    const dz = z - camZ;
    const depth = dx * fX + dy * fY + dz * fZ;
    ss = FOCAL / depth;
    sx = SCREEN_X + (dx * rX + dz * rZ) * ss;
    sy = SCREEN_Y - (dx * uX + dy * uY + dz * uZ) * ss;
  };

  let wx = 0;
  let wy = 0;
  let wz = 0;
  let cxNow = 0;
  let yoff = 0;
  let pit = 0;

  const carWorld = (lx: number, ly: number, lz: number) => {
    wx = cxNow + lx - ly * Math.sin(pit);
    wy = yoff + ly + lx * Math.sin(pit);
    wz = lz;
  };

  const L = (lx: number, ly: number, lz: number) => {
    carWorld(lx, ly, lz);
    proj(wx, wy, wz);
    return { x: sx, y: sy, s: ss };
  };

  const planeCar = (ctx: CanvasRenderingContext2D, lx: number, ly: number, lz: number, ax: [number, number, number], bx: [number, number, number]) => {
    const o = L(lx, ly, lz);
    const a = L(lx + ax[0], ly + ax[1], lz + ax[2]);
    const b = L(lx + bx[0], ly + bx[1], lz + bx[2]);
    ctx.transform(a.x - o.x, a.y - o.y, b.x - o.x, b.y - o.y, o.x, o.y);
    return o.s;
  };

  const planeWorld = (ctx: CanvasRenderingContext2D, x: number, y: number, z: number) => {
    proj(x, y, z);
    const ox = sx;
    const oy = sy;
    const os = ss;
    proj(x + 1, y, z);
    const ax = sx - ox;
    const ay = sy - oy;
    proj(x, y, z + 1);
    ctx.transform(ax, ay, sx - ox, sy - oy, ox, oy);
    return os;
  };

  const face = (ctx: CanvasRenderingContext2D, k: Tech, fill: string, pts: [number, number, number][], width = 1.3) => {
    ctx.beginPath();
    pts.forEach(([x, y, z], n) => {
      const p = L(x, y, z);
      if (n === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    ctx.closePath();
    outline(ctx, k, fill, width);
  };

  const strokeSeg = (ctx: CanvasRenderingContext2D, color: string, width: number, segs: [number, number, number, number, number, number][]) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = "round";
    ctx.beginPath();
    for (const [x0, y0, z0, x1, y1, z1] of segs) {
      const a = L(x0, y0, z0);
      ctx.moveTo(a.x, a.y);
      const b = L(x1, y1, z1);
      ctx.lineTo(b.x, b.y);
    }
    ctx.stroke();
  };

  const solid = (ctx: CanvasRenderingContext2D, k: Tech, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) => {
    face(ctx, k, k.panel, [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]]);
    face(ctx, k, k.panel2, [[x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0]]);
    face(ctx, k, k.panel, [[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]]);
  };

  const wheel = (ctx: CanvasRenderingContext2D, k: Tech, lx: number, lz: number, spin: number) => {
    ctx.save();
    const s = planeCar(ctx, lx, WHEEL_R, lz, [1, 0, 0], [0, -1, 0]);
    ctx.beginPath();
    ctx.arc(0, 0, WHEEL_R, 0, Math.PI * 2);
    ctx.fillStyle = k.panel2;
    ctx.fill();
    ctx.strokeStyle = k.ink;
    ctx.lineWidth = 2.6 / s;
    ctx.stroke();
    ctx.strokeStyle = k.line;
    ctx.lineWidth = 1 / s;
    ctx.beginPath();
    ctx.arc(0, 0, WHEEL_R * 0.72, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = k.muted;
    ctx.beginPath();
    for (let i = 0; i < 5; i += 1) {
      const a = spin + (i * Math.PI * 2) / 5;
      ctx.moveTo(Math.cos(a) * 1.2, Math.sin(a) * 1.2);
      ctx.lineTo(Math.cos(a) * WHEEL_R * 0.7, Math.sin(a) * WHEEL_R * 0.7);
    }
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 1.3, 0, Math.PI * 2);
    ctx.fillStyle = k.ink;
    ctx.fill();
    ctx.restore();
  };

  const cylinder = (ctx: CanvasRenderingContext2D, k: Tech, lx: number, lz: number, y0: number, y1: number, r: number, fill: string) => {
    const n = 6;
    for (const pass of [0, 1]) {
      for (let i = 0; i <= n; i += 1) {
        ctx.save();
        const s = planeCar(ctx, lx, lerp(y0, y1, i / n), lz, [1, 0, 0], [0, 0, 1]);
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        if (pass === 0) {
          ctx.strokeStyle = k.ink;
          ctx.lineWidth = 3.6 / s;
          ctx.stroke();
        } else {
          ctx.fillStyle = fill;
          ctx.strokeStyle = fill;
          ctx.lineWidth = 1.2 / s;
          ctx.fill();
          ctx.stroke();
        }
        ctx.restore();
      }
    }
    ctx.save();
    const s = planeCar(ctx, lx, y1, lz, [1, 0, 0], [0, 0, 1]);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fillStyle = k.panel;
    ctx.fill();
    ctx.strokeStyle = k.ink;
    ctx.lineWidth = 1.4 / s;
    ctx.stroke();
    ctx.restore();
  };

  const axes3 = (ctx: CanvasRenderingContext2D, k: Tech, lx: number, ly: number, lz: number, len: number) => {
    const o = L(lx, ly, lz);
    const ends: [string, number, number, number][] = [[k.x, lx + len, ly, lz], [k.y, lx, ly, lz - len], [k.z, lx, ly + len, lz]];
    ctx.lineCap = "round";
    ctx.lineWidth = 1.7;
    for (const [col, x, y, z] of ends) {
      const e = L(x, y, z);
      ctx.strokeStyle = col;
      ctx.beginPath();
      ctx.moveTo(o.x, o.y);
      ctx.lineTo(e.x, e.y);
      ctx.stroke();
    }
    ctx.fillStyle = k.ink;
    ctx.beginPath();
    ctx.arc(o.x, o.y, 1.7, 0, Math.PI * 2);
    ctx.fill();
  };

  const bbox = (ctx: CanvasRenderingContext2D, k: Tech, r: Region, t0: number, t: number) => {
    const age = t - t0;
    if (age < 0) return;
    const sc = Math.max(0.01, easeOutBack(age / 0.3, 2));
    const cx = (r.x0 + r.x1) / 2;
    const cy = (r.y0 + r.y1) / 2;
    const cz = (r.z0 + r.z1) / 2;
    const px: number[] = [];
    const py: number[] = [];
    for (let i = 0; i < 8; i += 1) {
      const x = i & 1 ? r.x1 : r.x0;
      const y = i & 2 ? r.y1 : r.y0;
      const z = i & 4 ? r.z1 : r.z0;
      proj(cx + (x - cx) * sc, cy + (y - cy) * sc, cz + (z - cz) * sc);
      px.push(sx);
      py.push(sy);
    }
    ctx.save();
    ctx.strokeStyle = k.accent;
    ctx.globalAlpha = Math.min(1, age / 0.15) * 0.9;
    ctx.lineWidth = 1.2;
    ctx.lineJoin = "round";
    ctx.setLineDash([4, 3]);
    ctx.lineDashOffset = -t * 8;
    ctx.beginPath();
    for (let i = 0; i < 8; i += 1) {
      for (const bit of [1, 2, 4]) {
        if (i & bit) continue;
        const j = i | bit;
        ctx.moveTo(px[i]!, py[i]!);
        ctx.lineTo(px[j]!, py[j]!);
      }
    }
    ctx.stroke();
    ctx.restore();
  };

  const binColors = (k: Tech, dark: boolean) => {
    const key = dark ? "d" : "l";
    let cols = colorCache[key];
    if (!cols) {
      cols = [];
      for (let b = 0; b < BINS; b += 1) cols.push(mix(k.subtle, k.accent, 0.9 * Math.pow(b / (BINS - 1), 3)));
      colorCache[key] = cols;
    }
    return cols;
  };

  return (ctx: CanvasRenderingContext2D, t: number, palette) => {
    const k = tech(palette);
    const dark = palette.dark;
    const done = t - TSTOP;

    const tx = carX(t) * 0.55 + 4;
    const dist = lerp(205, 262, easeInOut(phase(t, 3.1, 4.3)));
    setCamera(tx, dist);

    cxNow = carX(t);
    const speedAt = (u: number) => (carX(u + 0.02) - carX(u - 0.02)) / 0.04;
    const v = speedAt(t);
    const acc = (speedAt(t + 0.03) - speedAt(t - 0.03)) / 0.06;
    const vn = clamp(v / 45);
    const after = Math.max(0, done);
    pit = clamp(acc / 70, -1, 1) * 0.035 + (done > 0 ? 0.02 * Math.exp(-after * 6) * Math.sin(after * 18) : 0);
    yoff = Math.sin(t * 23) * 0.18 * vn;

    ctx.fillStyle = k.bg;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    ctx.lineCap = "butt";
    ctx.lineWidth = 1;
    ctx.strokeStyle = k.line;
    ctx.globalAlpha = dark ? 0.4 : 0.55;
    ctx.beginPath();
    for (let x = -180; x <= 140; x += 20) {
      proj(x, 0, -110);
      ctx.moveTo(sx, sy);
      proj(x, 0, 120);
      ctx.lineTo(sx, sy);
    }
    for (let z = -100; z <= 120; z += 20) {
      proj(-180, 0, z);
      ctx.moveTo(sx, sy);
      proj(140, 0, z);
      ctx.lineTo(sx, sy);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;

    ctx.strokeStyle = k.subtle;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    for (const z of [-16, 16]) {
      proj(-180, 0, z);
      ctx.moveTo(sx, sy);
      proj(140, 0, z);
      ctx.lineTo(sx, sy);
    }
    for (let x = -176; x < 140; x += 16) {
      proj(x, 0, 0);
      ctx.moveTo(sx, sy);
      proj(x + 7, 0, 0);
      ctx.lineTo(sx, sy);
    }
    ctx.stroke();

    const reveal = clamp((t - 0.35) / 0.25);
    if (reveal > 0) {
      ctx.save();
      ctx.strokeStyle = k.subtle;
      ctx.globalAlpha = 0.7;
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 4]);
      ctx.beginPath();
      for (let n = 0; n <= 48; n += 1) {
        const a = (n / 48) * Math.PI * 2;
        proj(cxNow + Math.cos(a) * RANGE * reveal, 0, Math.sin(a) * RANGE * reveal);
        if (n === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      }
      ctx.stroke();
      ctx.restore();
    }

    if (t < TSTOP) {
      ctx.save();
      ctx.strokeStyle = k.accent;
      ctx.globalAlpha = 0.85;
      ctx.lineWidth = 1.3;
      ctx.setLineDash([6, 4]);
      ctx.lineDashOffset = -t * 14;
      ctx.beginPath();
      proj(Math.max(cxNow, X_START), 0, 0);
      ctx.moveTo(sx, sy);
      proj(X_END, 0, 0);
      ctx.lineTo(sx, sy);
      ctx.stroke();
      ctx.restore();
    }

    const reached = clamp(done / 0.25);
    ctx.save();
    const gs = planeWorld(ctx, X_END, 0, 0);
    ctx.strokeStyle = reached > 0 ? k.accent : k.muted;
    ctx.lineWidth = 1.4 / gs;
    ctx.setLineDash([4 / gs, 3 / gs]);
    ctx.lineDashOffset = (-t * 12) / gs;
    ctx.beginPath();
    ctx.arc(0, 0, 34, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      ctx.moveTo(dx * 28, dz * 28);
      ctx.lineTo(dx * 40, dz * 40);
    }
    ctx.stroke();
    if (reached > 0) {
      ctx.globalAlpha = reached;
      ctx.fillStyle = k.accentFaint;
      ctx.beginPath();
      ctx.arc(0, 0, 34, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    const cols = binColors(k, dark);
    let nf = 0;
    for (let b = 0; b < BINS; b += 1) {
      ctx.fillStyle = cols[b]!;
      ctx.beginPath();
      for (let j = binStart[b]!; j < binStart[b + 1]!; j += 1) {
        const i = ORD[j]!;
        const age = t - TS[i]!;
        if (age < 0) continue;
        proj(PX[i]!, PY[i]!, PZ[i]!);
        const h = ss * (0.3 + 0.3 * easeOut(age / 0.15));
        ctx.rect(sx - h, sy - h, h * 2, h * 2);
        if (age < 0.14) {
          freshX[nf] = sx;
          freshY[nf] = sy;
          freshR[nf] = h * 1.5;
          nf += 1;
        }
      }
      ctx.fill();
    }
    if (nf > 0) {
      ctx.fillStyle = k.accent;
      ctx.beginPath();
      for (let n = 0; n < nf; n += 1) ctx.rect(freshX[n]! - freshR[n]!, freshY[n]! - freshR[n]!, freshR[n]! * 2, freshR[n]! * 2);
      ctx.fill();
    }

    ctx.lineJoin = "round";
    const footprint = [[-22, -9.5], [22, -9.5], [22, 9.5], [-22, 9.5]] as const;
    ctx.beginPath();
    footprint.forEach(([x, z], n) => {
      proj(cxNow + x, 0, z);
      if (n === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    });
    ctx.closePath();
    ctx.fillStyle = k.accentFaint;
    ctx.fill();

    const spin = cxNow / WHEEL_R;
    wheel(ctx, k, 13, 10.6, spin);
    wheel(ctx, k, -13, 10.6, spin);
    solid(ctx, k, -22, 22, 4.5, 14, -9.5, 9.5);
    solid(ctx, k, -15, 11, 14, 25, -8.5, 8.5);
    strokeSeg(ctx, k.line, 1, [
      [-8, 5.5, -9.5, -8, 13, -9.5],
      [2.5, 5.5, -9.5, 2.5, 13, -9.5],
      [22, 9.5, -9, 22, 9.5, 9],
    ]);
    strokeSeg(ctx, k.muted, 1.4, [
      [-6.5, 11.5, -9.5, -3, 11.5, -9.5],
      [4, 11.5, -9.5, 7.5, 11.5, -9.5],
    ]);
    face(ctx, k, k.panel2, [[-13.5, 15.5, -8.5], [-13.5, 23, -8.5], [-4, 23, -8.5], [-4, 15.5, -8.5]], 1.1);
    face(ctx, k, k.panel2, [[-1.5, 15.5, -8.5], [-1.5, 23, -8.5], [5, 23, -8.5], [9, 15.5, -8.5]], 1.1);
    face(ctx, k, k.panel2, [[11, 15.5, -7], [11, 23, -7], [11, 23, 7], [11, 15.5, 7]], 1.1);
    for (const z of [-7.8, 4.2]) face(ctx, k, k.panel2, [[22, 8, z], [22, 12, z], [22, 12, z + 3.6], [22, 8, z + 3.6]], 1.1);
    strokeSeg(ctx, k.line, 1, [
      [22, 7, -3, 22, 7, 3],
      [22, 9, -3, 22, 9, 3],
      [22, 11, -3, 22, 11, 3],
    ]);
    strokeSeg(ctx, k.ink, 1.5, [[22, 5.2, -9, 22, 5.2, 9]]);

    wheel(ctx, k, 13, -10.6, spin);
    wheel(ctx, k, -13, -10.6, spin);

    strokeSeg(ctx, k.ink, 1.4, [
      [-13, 25, -6, -13, 26.5, -6],
      [-13, 25, 6, -13, 26.5, 6],
      [9, 25, -6, 9, 26.5, -6],
      [9, 25, 6, 9, 26.5, 6],
      [-13, 26.5, -6, 9, 26.5, -6],
      [-13, 26.5, 6, 9, 26.5, 6],
      [-9, 26.5, -6, -9, 26.5, 6],
      [-3, 26.5, -6, -3, 26.5, 6],
      [5, 26.5, -6, 5, 26.5, 6],
    ]);
    cylinder(ctx, k, 6.5, 3.5, 26.5, 28.2, 2, k.panel2);

    if (t >= TSTART - 0.05) {
      carWorld(LID_X, LID_BEAM, 0);
      const bx = wx;
      const by = wy;
      const bz = wz;
      const theta = OMEGA * t;
      const R = RANGE * reveal;
      ctx.save();
      ctx.fillStyle = k.ray;
      ctx.globalAlpha = 0.6;
      for (const span of [1.0, 0.55, 0.22]) {
        ctx.beginPath();
        proj(bx, by, bz);
        ctx.moveTo(sx, sy);
        for (let n = 0; n <= 12; n += 1) {
          const a = theta - span * (1 - n / 12);
          proj(bx + Math.cos(a) * R, by, bz + Math.sin(a) * R);
          ctx.lineTo(sx, sy);
        }
        ctx.closePath();
        ctx.fill();
      }
      ctx.strokeStyle = k.accent;
      ctx.globalAlpha = 0.9;
      ctx.lineWidth = 1.3;
      ctx.lineCap = "round";
      ctx.beginPath();
      proj(bx, by, bz);
      ctx.moveTo(sx, sy);
      proj(bx + Math.cos(theta) * R, by, bz + Math.sin(theta) * R);
      ctx.lineTo(sx, sy);
      ctx.stroke();
      ctx.restore();
    }

    cylinder(ctx, k, LID_X, 0, LID_Y0, LID_Y1, 4.2, k.panel2);
    ctx.save();
    const ls = planeCar(ctx, LID_X, LID_BEAM, 0, [1, 0, 0], [0, 0, 1]);
    ctx.strokeStyle = k.accent;
    ctx.lineWidth = 1.5 / ls;
    ctx.beginPath();
    ctx.arc(0, 0, 4.25, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    ctx.save();
    const lt = planeCar(ctx, LID_X, LID_Y1, 0, [1, 0, 0], [0, 0, 1]);
    const th = OMEGA * t;
    ctx.strokeStyle = k.accent;
    ctx.lineWidth = 1.5 / lt;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(th) * 3.2, Math.sin(th) * 3.2);
    ctx.stroke();
    ctx.restore();

    axes3(ctx, k, LID_X, LID_Y1, 0, 10);

    REGIONS.forEach((r, n) => bbox(ctx, k, r, detectAt[n]!, t));

    if (done > 0) {
      for (const delay of [0, 0.22, 0.44]) {
        const a = (done - delay) / 0.95;
        if (a <= 0 || a >= 1) continue;
        ctx.save();
        const s = planeWorld(ctx, X_END, 0.2, 0);
        ring(ctx, 0, 0, 1 - Math.pow(1 - a, 2), 62, k.accent, 1.6 / s);
        ctx.restore();
      }
      proj(X_END, 48, 0);
      doneBadge(ctx, k, sx, sy, 1.15 * easeOutBack(phase(done, 0.18, 0.55)));
    }
  };
}

export const carScene: Scene = { id: "car", title: "3D lidar perception", duration: DURATION, create };
