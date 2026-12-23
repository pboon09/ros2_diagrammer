import { clamp, easeInOut, easeOut, lerp, phase } from "./draw.ts";
import { easeOutBack } from "./fx.ts";
import { backdrop, doneBadge, ground, joint, link, outline, ring, target, tech, tfAxes, type Tech } from "./tech.ts";
import { HEIGHT, WIDTH, type Frame, type Scene } from "./types.ts";

const GROUND = 206;
const DOG_X = 200;
const SPEED = 120;
const STEP = 1 / 240;
const END_T = 6;
const AMP = 19;
const STANCE = 0.55;
const STRIDE = (2 * AMP) / STANCE;
const UPPER = 24;
const LOWER = 24;
const FOOT_R = 3.5;
const BODY_Y = 47;
const DURATION = 4.6;
const STOP_START = 3.35;
const STOP_END = 3.95;
const T_BADGE = 4.0;

interface Jump {
  j0: number;
  j1: number;
  h: number;
  depth: number;
  boost: number;
  plan: number;
  w: number;
  bh: number;
}

const JUMPS: Jump[] = [
  { j0: 1.25, j1: 2.05, h: 40, depth: 10, boost: 0.6, plan: 0.62, w: 34, bh: 28 },
  { j0: 2.85, j1: 3.3, h: 22, depth: 6, boost: 0.6, plan: 2.35, w: 26, bh: 14 },
];

const LEGS = [
  { lx: 30, off: 0, far: false },
  { lx: 30, off: 0.5, far: true },
  { lx: -30, off: 0.5, far: false },
  { lx: -30, off: 0, far: true },
];

function airBump(t: number, j: Jump) {
  return Math.sin(phase(t, j.j0, j.j1) * Math.PI);
}

function speedAt(t: number) {
  let boost = 1;
  for (const j of JUMPS) boost += j.boost * airBump(t, j);
  return SPEED * easeInOut(phase(t, 0.05, 0.6)) * boost * (1 - easeInOut(phase(t, STOP_START, STOP_END)));
}

function buildScroll() {
  const n = Math.ceil(END_T / STEP) + 2;
  const table = new Float32Array(n);
  for (let i = 1; i < n; i += 1) table[i] = table[i - 1]! + speedAt(i * STEP) * STEP;
  return (t: number) => {
    const f = clamp(t, 0, END_T) / STEP;
    const i = Math.floor(f);
    return lerp(table[i]!, table[Math.min(n - 1, i + 1)]!, f - i);
  };
}

function lift(t: number) {
  let y = 0;
  for (const j of JUMPS) {
    if (t > j.j0 && t < j.j1) {
      const u = (t - j.j0) / (j.j1 - j.j0);
      y = Math.max(y, 4 * u * (1 - u) * j.h);
    }
  }
  return y;
}

function dipAt(t: number) {
  let d = 0;
  for (const j of JUMPS) {
    if (t >= j.j0 - 0.3 && t < j.j0) d += j.depth * easeInOut(phase(t, j.j0 - 0.3, j.j0));
    else if (t >= j.j0 && t < j.j0 + 0.1) d += j.depth * (1 - easeOut(phase(t, j.j0, j.j0 + 0.1)));
    else if (t >= j.j1 && t < j.j1 + 0.4) {
      const u = phase(t, j.j1, j.j1 + 0.4);
      d += j.depth * 1.15 * Math.sin(u * Math.PI) * (1 - 0.3 * u);
    }
  }
  return d;
}

function tuckAt(t: number) {
  let w = 0;
  for (const j of JUMPS) {
    if (t > j.j0 && t < j.j1) {
      const up = easeInOut(phase(t, j.j0, j.j0 + 0.12));
      const down = 1 - easeInOut(phase(t, j.j1 - 0.16, j.j1));
      w = Math.max(w, Math.min(up, down));
    }
  }
  return w;
}

function solveKnee(hx: number, hy: number, fx: number, fy: number) {
  let dx = fx - hx;
  let dy = fy - hy;
  let d = Math.hypot(dx, dy);
  const max = UPPER + LOWER - 0.01;
  if (d > max) {
    dx = (dx / d) * max;
    dy = (dy / d) * max;
    d = max;
  }
  const base = Math.atan2(dy, dx);
  const a = Math.acos(clamp((UPPER * UPPER + d * d - LOWER * LOWER) / (2 * UPPER * d), -1, 1));
  const th = base + a;
  return { kx: hx + Math.cos(th) * UPPER, ky: hy + Math.sin(th) * UPPER, fx: hx + dx, fy: hy + dy };
}

function poly(ctx: CanvasRenderingContext2D, pts: number[]) {
  ctx.beginPath();
  ctx.moveTo(pts[0]!, pts[1]!);
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i]!, pts[i + 1]!);
  ctx.closePath();
}

function chamfer(ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, c: number) {
  poly(ctx, [x0 + c, y0, x1 - c, y0, x1, y0 + c, x1, y1 - c, x1 - c, y1, x0 + c, y1, x0, y1 - c, x0, y0 + c]);
}

interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

function drawBox(ctx: CanvasRenderingContext2D, k: Tech, b: Box) {
  ctx.beginPath();
  ctx.rect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0);
  outline(ctx, k, k.panel2);
  ctx.save();
  ctx.beginPath();
  ctx.rect(b.x0 + 1, b.y0 + 1, b.x1 - b.x0 - 2, b.y1 - b.y0 - 2);
  ctx.clip();
  ctx.strokeStyle = k.line;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = b.x0 - (b.y1 - b.y0); x < b.x1; x += 6) {
    ctx.moveTo(x, b.y1);
    ctx.lineTo(x + (b.y1 - b.y0), b.y0);
  }
  ctx.stroke();
  ctx.restore();
  ctx.beginPath();
  ctx.rect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0);
  ctx.strokeStyle = k.ink;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = k.ink;
  for (const [px, py] of [
    [b.x0 + 3, b.y0 + 3],
    [b.x1 - 3, b.y0 + 3],
  ] as const) {
    ctx.beginPath();
    ctx.arc(px, py, 1, 0, Math.PI * 2);
    ctx.fill();
  }
}

function rayBox(ox: number, oy: number, dx: number, dy: number, b: Box) {
  let tmin = 0;
  let tmax = 1e9;
  for (const [o, d, lo, hi] of [
    [ox, dx, b.x0, b.x1],
    [oy, dy, b.y0, b.y1],
  ] as const) {
    if (Math.abs(d) < 1e-6) {
      if (o < lo || o > hi) return -1;
    } else {
      let a = (lo - o) / d;
      let c = (hi - o) / d;
      if (a > c) [a, c] = [c, a];
      tmin = Math.max(tmin, a);
      tmax = Math.min(tmax, c);
      if (tmin > tmax) return -1;
    }
  }
  return tmin;
}

function create(): Frame {
  const scroll = buildScroll();
  const worldX = JUMPS.map((j) => scroll((j.j0 + j.j1) / 2) + DOG_X + 4);
  const targetWorld = scroll(END_T) + DOG_X;
  const arcs = JUMPS.map((j) => {
    const pts: number[] = [];
    for (let i = 0; i <= 28; i += 1) {
      const tt = lerp(j.j0 - 0.02, j.j1 + 0.02, i / 28);
      pts.push(scroll(tt) + DOG_X, GROUND - BODY_Y - lift(tt));
    }
    return pts;
  });

  return (ctx, t, palette) => {
    const k = tech(palette);
    const s = scroll(t);
    const wrap = (x: number, period: number, pad: number) => ((((x % period) + period) % period) - pad);

    backdrop(ctx, k);

    ctx.strokeStyle = k.line;
    ctx.lineWidth = 1;
    ctx.setLineDash([2, 4]);
    ctx.beginPath();
    for (let x = 0; x <= WIDTH; x += 8) {
      const w = x + s * 0.4;
      const y = 150 + Math.sin(w * 0.012) * 9 + Math.sin(w * 0.031 + 1) * 4;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = k.bg;
    ctx.fillRect(0, GROUND + 1, WIDTH, HEIGHT - GROUND);
    ground(ctx, k, GROUND, 0, WIDTH, s);
    ctx.strokeStyle = k.subtle;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i < 16; i += 1) {
      const x = wrap(i * 40 - s, 640, 40) + 0.5;
      ctx.moveTo(x, GROUND + 18);
      ctx.lineTo(x, GROUND + (i % 5 === 0 ? 32 : 25));
    }
    ctx.moveTo(0, GROUND + 18.5);
    ctx.lineTo(WIDTH, GROUND + 18.5);
    ctx.stroke();

    const boxes: Box[] = JUMPS.map((j, i) => {
      const cx = worldX[i]! - s;
      return { x0: cx - j.w / 2, y0: GROUND - j.bh, x1: cx + j.w / 2, y1: GROUND };
    });
    for (const b of boxes) if (b.x1 > -10 && b.x0 < 570) drawBox(ctx, k, b);

    const tx = targetWorld - s;
    const reached = easeOut(phase(t, 3.9, 4.1));
    if (tx > -20 && tx < 580) {
      ctx.strokeStyle = reached > 0 ? k.accent : k.subtle;
      ctx.lineWidth = 1;
      ctx.setLineDash([2, 3]);
      ctx.beginPath();
      ctx.moveTo(tx, GROUND - 1);
      ctx.lineTo(tx, GROUND - 3);
      ctx.stroke();
      ctx.setLineDash([]);
      target(ctx, k, tx, GROUND - 14, 10, t, reached);
    }

    const v = speedAt(t);
    const gW = clamp(v / (SPEED * 0.4));
    const J = lift(t);
    const dip = dipAt(t);
    const tuck = tuckAt(t);
    const act = clamp(dip / 7 + tuck);
    const ph = s / STRIDE;
    const bob = 1.6 * gW * (0.5 + 0.5 * Math.cos(4 * Math.PI * (ph - 0.025))) * (1 - tuck);
    const vy = (lift(t + 0.02) - lift(t - 0.02)) / 0.04;
    const tilt = J > 0 ? clamp(-vy * 0.0009, -0.2, 0.2) : 0;
    const bx = DOG_X;
    const by = GROUND - BODY_Y - bob - J + dip;
    const cos = Math.cos(tilt);
    const sin = Math.sin(tilt);
    const rot = (lx: number, ly: number) => ({ x: bx + lx * cos - ly * sin, y: by + lx * sin + ly * cos });

    for (let i = 0; i < JUMPS.length; i += 1) {
      const j = JUMPS[i]!;
      const arc = arcs[i]!;
      const grow = easeInOut(phase(t, j.plan, j.plan + 0.3));
      const fade = 1 - phase(t, j.j1 + 0.1, j.j1 + 0.5);
      if (grow <= 0 || fade <= 0) continue;
      const n = Math.max(1, Math.floor(grow * 28));
      ctx.save();
      ctx.globalAlpha = fade;
      ctx.strokeStyle = k.accent;
      ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 4]);
      ctx.lineDashOffset = -t * 10;
      ctx.beginPath();
      ctx.moveTo(arc[0]! - s, arc[1]!);
      for (let p = 1; p <= n; p += 1) ctx.lineTo(arc[p * 2]! - s, arc[p * 2 + 1]!);
      ctx.stroke();
      ctx.setLineDash([]);
      if (grow > 0.95) {
        const lx = arc[56]! - s;
        ctx.beginPath();
        ctx.arc(lx, GROUND - 1, 4, 0, Math.PI * 2);
        ctx.moveTo(lx - 7, GROUND - 1);
        ctx.lineTo(lx + 7, GROUND - 1);
        ctx.stroke();
      }
      ctx.restore();
    }

    const cam = rot(62, -4);
    const fan = phase(t, 0.2, 0.45) * (1 - phase(t, 3.3, 3.6));
    if (fan > 0) {
      const RAYS = 9;
      const range = 150;
      const ends: { x: number; y: number; kind: number }[] = [];
      for (let i = 0; i < RAYS; i += 1) {
        const a = tilt + 0.02 + i * 0.07;
        const dx = Math.cos(a);
        const dy = Math.sin(a);
        let best = range;
        let kind = 0;
        for (const b of boxes) {
          const d = rayBox(cam.x, cam.y, dx, dy, b);
          if (d >= 0 && d < best) {
            best = d;
            kind = 2;
          }
        }
        if (dy > 0) {
          const g = (GROUND - cam.y) / dy;
          if (g < best) {
            best = g;
            kind = 1;
          }
        }
        ends.push({ x: cam.x + dx * best, y: cam.y + dy * best, kind });
      }
      ctx.save();
      ctx.globalAlpha = fan;
      ctx.fillStyle = k.accentFaint;
      ctx.beginPath();
      ctx.moveTo(cam.x, cam.y);
      for (const e of ends) ctx.lineTo(e.x, e.y);
      ctx.closePath();
      ctx.fill();
      ctx.lineWidth = 1;
      for (const e of ends) {
        ctx.strokeStyle = e.kind === 2 ? k.accent : k.ray;
        ctx.beginPath();
        ctx.moveTo(cam.x, cam.y);
        ctx.lineTo(e.x, e.y);
        ctx.stroke();
      }
      for (const e of ends) {
        if (e.kind === 0) continue;
        ctx.fillStyle = e.kind === 2 ? k.accent : k.subtle;
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.kind === 2 ? 2.2 : 1.4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    const drawLeg = (leg: (typeof LEGS)[number]) => {
      const hip = rot(leg.lx, 9);
      let p = (ph + leg.off) % 1;
      if (p < 0) p += 1;
      let gx: number;
      let gy = GROUND - FOOT_R;
      if (p < STANCE) {
        gx = AMP - 2 * AMP * (p / STANCE);
      } else {
        const u = (p - STANCE) / (1 - STANCE);
        gx = -AMP + 2 * AMP * easeInOut(u);
        gy -= Math.sin(u * Math.PI) * 12;
      }
      const stand = bx + leg.lx + (leg.far ? 3 : -2);
      const footX = lerp(stand, bx + leg.lx + gx, gW);
      const footY = lerp(GROUND - FOOT_R, gy, gW);
      const dir = leg.lx > 0 ? 1 : -1;
      const ik = solveKnee(hip.x, hip.y, lerp(footX, hip.x + dir * 13, tuck), lerp(footY, hip.y + 19, tuck));
      const fill = leg.far ? k.panel2 : k.panel;
      link(ctx, k, hip.x, hip.y, ik.kx, ik.ky, 4.2, fill);
      link(ctx, k, ik.kx, ik.ky, ik.fx, ik.fy, 3.2, fill);
      ctx.beginPath();
      ctx.arc(ik.fx, ik.fy, FOOT_R, 0, Math.PI * 2);
      outline(ctx, k, k.ink, 1.2);
      joint(ctx, k, ik.kx, ik.ky, 3.6, leg.far ? 0 : act);
      return hip;
    };

    const farHips = LEGS.filter((l) => l.far).map(drawLeg);
    for (const h of farHips) {
      ctx.beginPath();
      ctx.arc(h.x, h.y, 5.5, 0, Math.PI * 2);
      outline(ctx, k, k.panel2, 1.2);
    }

    ctx.save();
    ctx.translate(bx, by);
    ctx.rotate(tilt);
    chamfer(ctx, -44, -14, 44, 14, 6);
    outline(ctx, k, k.panel);
    ctx.strokeStyle = k.line;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-22.5, -13);
    ctx.lineTo(-22.5, 13);
    ctx.moveTo(9.5, -13);
    ctx.lineTo(9.5, 13);
    ctx.moveTo(-22, 6.5);
    ctx.lineTo(9, 6.5);
    ctx.stroke();
    ctx.beginPath();
    ctx.rect(-40, -9, 14, 8);
    outline(ctx, k, k.panel2, 1);
    ctx.fillStyle = k.line;
    for (const [px, py] of [
      [-39, 10],
      [39, 10],
      [-39, -11],
      [-17, -11],
      [4, -11],
    ] as const) {
      ctx.beginPath();
      ctx.arc(px, py, 1.1, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.beginPath();
    ctx.roundRect(-8, -18, 20, 4, 1.5);
    outline(ctx, k, k.panel2, 1.2);
    ctx.strokeStyle = k.muted;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(34, -13);
    ctx.quadraticCurveTo(24, -22, 12, -16);
    ctx.stroke();
    ctx.beginPath();
    ctx.roundRect(-48, -5, 5, 10, 1.5);
    outline(ctx, k, k.panel2, 1.2);

    chamfer(ctx, 36, -13, 63, 9, 4);
    outline(ctx, k, k.panel2);
    ctx.beginPath();
    ctx.rect(49, -9, 11, 8);
    ctx.fillStyle = k.ink;
    ctx.fill();
    ctx.strokeStyle = k.line;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = k.panel2;
    for (const px of [52.5, 56.5]) {
      ctx.beginPath();
      ctx.arc(px, -5, 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = fan > 0.1 ? k.accent : k.line;
    ctx.beginPath();
    ctx.arc(42, -8, 1.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = k.line;
    ctx.beginPath();
    ctx.moveTo(42, 4);
    ctx.lineTo(58, 4);
    ctx.stroke();
    ctx.restore();

    for (const leg of LEGS) if (!leg.far) drawLeg(leg);
    for (const leg of LEGS) {
      if (leg.far) continue;
      const h = rot(leg.lx, 9);
      joint(ctx, k, h.x, h.y, 6, act);
    }

    tfAxes(ctx, k, bx, by, tilt, 18);
    tfAxes(ctx, k, cam.x, cam.y, tilt, 8, 1.2);

    for (let i = 0; i < JUMPS.length; i += 1) {
      const j = JUMPS[i]!;
      const age = (t - j.j1) / 0.5;
      ring(ctx, scroll(j.j1) + DOG_X - s, GROUND - 1, age, 22, k.muted, 1.2);
    }

    ring(ctx, tx, GROUND - 14, (t - 3.95) / 0.6, 30, k.accent);
    ring(ctx, tx, GROUND - 14, (t - 4.2) / 0.6, 30, k.accent);
    const badge = easeOutBack(phase(t, T_BADGE, 4.3));
    if (t > T_BADGE) doneBadge(ctx, k, bx + 8, by - 46, badge);
  };
}

export const quadrupedScene: Scene = { id: "quadruped", title: "Quadruped locomotion", duration: DURATION, create };
