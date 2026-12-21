import { clamp, easeInOut, easeOut, lerp, phase } from "./draw.ts";
import { backdrop, capsule, corners, doneBadge, ground, joint, link, outline, ring, target, tech, tfAxes, type Tech } from "./tech.ts";
import type { Frame, Scene } from "./types.ts";

const DURATION = 4.4;
const GROUND = 212;
const SHOULDER = { x: 150, y: 168 };
const L1 = 140;
const L2 = 134;
const BOX = 28;
const G = 44;
const PERIOD = 0.82;
const START = 0.25;
const TOWER_X = 385;
const COUNT = 4;
const RETREAT = 0.68;

type Pt = { x: number; y: number };
type Seg = { a: number; b: number; from: Pt; to: Pt; ease: (u: number) => number; lift: number; plan: boolean };

const PILE: Pt[] = [
  { x: 280, y: GROUND - BOX * 1.5 },
  { x: 240, y: GROUND - BOX * 1.5 },
  { x: 280, y: GROUND - BOX / 2 },
  { x: 240, y: GROUND - BOX / 2 },
];
const HOME: Pt = { x: 265, y: 80 };

const placeCenter = (n: number): Pt => ({ x: TOWER_X, y: GROUND - BOX / 2 - n * BOX });
const t0Of = (n: number) => START + n * PERIOD;
const grabAt = (n: number) => t0Of(n) + 0.42 * PERIOD;
const releaseAt = (n: number) => t0Of(n) + 0.88 * PERIOD;

function ik(w: Pt) {
  const dx = w.x - SHOULDER.x;
  const dy = w.y - SHOULDER.y;
  const d = clamp(Math.hypot(dx, dy), 40, (L1 + L2) * 0.995);
  const a = Math.atan2(dy, dx);
  const beta = Math.acos(clamp((d * d + L1 * L1 - L2 * L2) / (2 * d * L1), -1, 1));
  const th = a - beta;
  const elbow = { x: SHOULDER.x + Math.cos(th) * L1, y: SHOULDER.y + Math.sin(th) * L1 };
  const wrist = { x: SHOULDER.x + Math.cos(a) * d, y: SHOULDER.y + Math.sin(a) * d };
  const fore = Math.atan2(wrist.y - elbow.y, wrist.x - elbow.x);
  return { elbow, wrist, q1: th, q2: fore - th, q3: -fore };
}

function buildSegments() {
  const segs: Seg[] = [];
  let prev = HOME;
  for (let n = 0; n < COUNT; n += 1) {
    const t0 = t0Of(n);
    const pile = PILE[n]!;
    const place = placeCenter(n);
    const grasp = { x: pile.x, y: pile.y - G };
    const hoverPick = { x: grasp.x, y: grasp.y - 30 };
    const wristPlace = { x: place.x, y: place.y - G };
    const hoverPlace = { x: place.x, y: wristPlace.y - 20 };
    segs.push({ a: n === 0 ? 0.12 : t0 - 0.06 * PERIOD, b: t0 + 0.26 * PERIOD, from: prev, to: hoverPick, ease: easeInOut, lift: n === 0 ? 0 : 28, plan: true });
    segs.push({ a: t0 + 0.26 * PERIOD, b: t0 + 0.38 * PERIOD, from: hoverPick, to: grasp, ease: easeInOut, lift: 0, plan: false });
    segs.push({ a: t0 + 0.46 * PERIOD, b: t0 + 0.78 * PERIOD, from: grasp, to: hoverPlace, ease: easeInOut, lift: 32, plan: true });
    segs.push({ a: t0 + 0.78 * PERIOD, b: t0 + 0.88 * PERIOD, from: hoverPlace, to: wristPlace, ease: easeInOut, lift: 0, plan: false });
    prev = wristPlace;
  }
  const t0 = t0Of(COUNT - 1);
  segs.push({ a: t0 + 0.93 * PERIOD, b: t0 + 0.93 * PERIOD + RETREAT, from: prev, to: HOME, ease: easeInOut, lift: 14, plan: true });
  return segs;
}

function posOn(s: Seg, e: number): Pt {
  return { x: lerp(s.from.x, s.to.x, e), y: lerp(s.from.y, s.to.y, e) - s.lift * Math.sin(Math.PI * clamp(e)) };
}

function drawBox(ctx: CanvasRenderingContext2D, k: Tech, cx: number, cy: number) {
  ctx.beginPath();
  ctx.roundRect(cx - BOX / 2, cy - BOX / 2, BOX, BOX, 2);
  outline(ctx, k, k.panel2);
  ctx.strokeStyle = k.line;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(cx - BOX / 2 + 1, cy - 6.5);
  ctx.lineTo(cx + BOX / 2 - 1, cy - 6.5);
  ctx.stroke();
  ctx.fillStyle = k.panel;
  ctx.strokeStyle = k.muted;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.rect(cx - 10, cy + 3.5, 13, 6);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = k.ink;
  for (const dx of [-8, -5.5, -3, -0.5]) ctx.fillRect(cx + dx, cy + 5, 1, 3);
}

function housing(ctx: CanvasRenderingContext2D, k: Tech, a: Pt, b: Pt, len: number, r: number) {
  const d = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  capsule(ctx, a.x, a.y, a.x + ((b.x - a.x) / d) * len, a.y + ((b.y - a.y) / d) * len, r);
  outline(ctx, k, k.panel2);
}

function create(): Frame {
  const segs = buildSegments();
  const lastSeg = segs[segs.length - 1]!;
  const finalRelease = releaseAt(COUNT - 1);

  const posAt = (t: number): Pt => {
    let cur = HOME;
    for (const s of segs) {
      if (t < s.a) return cur;
      if (t < s.b) return posOn(s, s.ease((t - s.a) / (s.b - s.a)));
      cur = s.to;
    }
    return cur;
  };

  const openAt = (t: number) => {
    if (t < START) return lerp(0.35, 1, easeInOut(phase(t, 0.08, 0.38)));
    const n = Math.min(COUNT - 1, Math.floor((t - START) / PERIOD));
    const f = (t - t0Of(n)) / PERIOD;
    if (f < 0.34) return 1;
    if (f < 0.42) return 1 - easeInOut((f - 0.34) / 0.08);
    if (f < 0.88) return 0;
    if (f < 0.94) return easeInOut((f - 0.88) / 0.06);
    if (n === COUNT - 1) return lerp(1, 0.35, easeInOut(phase(t, t0Of(n) + 0.94 * PERIOD, lastSeg.b)));
    return 1;
  };

  return (ctx, t, palette) => {
    const k = tech(palette);
    backdrop(ctx, k);
    ground(ctx, k, GROUND);

    const here = posAt(t);
    const prior = posAt(t - 0.04);
    const rig = ik(here);
    const old = ik(prior);
    const act1 = clamp((Math.abs(rig.q1 - old.q1) / 0.04) / 1.3);
    const act2 = clamp((Math.abs(rig.q2 - old.q2) / 0.04) / 1.3);
    const act3 = clamp((Math.abs(rig.q3 - old.q3) / 0.04) / 1.3);
    const wrist = rig.wrist;

    corners(ctx, k, 218, 148, 84, 64, 7);
    ctx.save();
    ctx.strokeStyle = k.subtle;
    ctx.lineWidth = 1.2;
    ctx.setLineDash([4, 3]);
    ctx.lineDashOffset = -t * 6;
    ctx.beginPath();
    ctx.rect(TOWER_X - BOX / 2 - 3.5, GROUND - COUNT * BOX - 4, BOX + 7, COUNT * BOX + 4);
    ctx.stroke();
    ctx.restore();
    ctx.fillStyle = k.subtle;
    for (const sx of [TOWER_X - 22, TOWER_X + 22]) ctx.fillRect(sx - 1, GROUND - 2, 2, 2);

    ctx.beginPath();
    ctx.roundRect(66, 184, 36, 28, 2);
    outline(ctx, k, k.panel2);
    ctx.strokeStyle = k.line;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (const y of [192, 197, 202]) {
      ctx.moveTo(71, y);
      ctx.lineTo(86, y);
    }
    ctx.stroke();
    ctx.fillStyle = Math.sin(t * 6) > 0 ? k.accent : k.subtle;
    ctx.beginPath();
    ctx.arc(95, 192, 1.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = k.muted;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(102, 200);
    ctx.quadraticCurveTo(114, 208, 134, 198);
    ctx.stroke();

    for (let n = 0; n < COUNT; n += 1) {
      if (t < grabAt(n)) drawBox(ctx, k, PILE[n]!.x, PILE[n]!.y);
      else if (t >= releaseAt(n)) {
        const p = placeCenter(n);
        drawBox(ctx, k, p.x, p.y);
      }
    }

    ctx.beginPath();
    ctx.roundRect(SHOULDER.x - 32, 205, 64, 7, 1);
    outline(ctx, k, k.panel2);
    ctx.fillStyle = k.ink;
    for (const bx of [-26, -18, 18, 26]) {
      ctx.beginPath();
      ctx.arc(SHOULDER.x + bx, 208.5, 1.3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.beginPath();
    ctx.roundRect(SHOULDER.x - 18, 188, 36, 17, 2);
    outline(ctx, k);
    ctx.strokeStyle = k.line;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(SHOULDER.x - 18, 196);
    ctx.lineTo(SHOULDER.x + 18, 196);
    ctx.stroke();
    ctx.beginPath();
    ctx.roundRect(SHOULDER.x - 14, SHOULDER.y - 2, 28, 22, 3);
    outline(ctx, k, k.panel2);

    link(ctx, k, SHOULDER.x, SHOULDER.y, rig.elbow.x, rig.elbow.y, 8.5);
    link(ctx, k, rig.elbow.x, rig.elbow.y, wrist.x, wrist.y, 7);
    housing(ctx, k, SHOULDER, rig.elbow, 16, 12.5);
    housing(ctx, k, rig.elbow, SHOULDER, 14, 11);
    housing(ctx, k, rig.elbow, wrist, 12, 10);
    housing(ctx, k, wrist, rig.elbow, 10, 8.5);
    joint(ctx, k, SHOULDER.x, SHOULDER.y, 8.5, act1);
    joint(ctx, k, rig.elbow.x, rig.elbow.y, 7.5, act2);
    joint(ctx, k, wrist.x, wrist.y, 6, act3);

    let holding = -1;
    for (let n = 0; n < COUNT; n += 1) if (t >= grabAt(n) && t < releaseAt(n)) holding = n;
    if (holding >= 0) drawBox(ctx, k, wrist.x, wrist.y + G);

    const wx = wrist.x;
    const wy = wrist.y;
    ctx.beginPath();
    ctx.roundRect(wx - 7, wy + 4, 14, 8, 1.5);
    outline(ctx, k, k.panel2);
    ctx.beginPath();
    ctx.rect(wx - 9, wy + 12, 18, 3);
    outline(ctx, k, k.panel2, 1.2);
    ctx.beginPath();
    ctx.roundRect(wx - 12, wy + 15, 24, 10, 1.5);
    outline(ctx, k);
    ctx.fillStyle = holding >= 0 ? k.accent : k.subtle;
    ctx.beginPath();
    ctx.arc(wx + 7, wy + 20, 1.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.rect(wx - 25, wy + 25, 50, 4);
    outline(ctx, k, k.panel2, 1.2);
    const off = BOX / 2 + 3 + openAt(t) * 9;
    for (const side of [-1, 1]) {
      const cx = wx + side * off;
      ctx.beginPath();
      ctx.rect(cx - 3, wy + 29, 6, 5);
      outline(ctx, k, k.panel2, 1.2);
      ctx.beginPath();
      ctx.moveTo(cx - side * 3, wy + 34);
      ctx.lineTo(cx + side * 3, wy + 34);
      ctx.lineTo(cx + side * 3, wy + 54);
      ctx.lineTo(cx - side * 0.5, wy + 54);
      ctx.lineTo(cx - side * 3, wy + 48);
      ctx.closePath();
      outline(ctx, k, k.panel, 1.2);
      ctx.fillStyle = k.muted;
      ctx.fillRect(cx - side * 3 - (side < 0 ? 0.8 : 0), wy + 38, 0.8, 10);
    }

    tfAxes(ctx, k, SHOULDER.x, 205, 0, 22, 1.8);
    tfAxes(ctx, k, wx, wy + 14, 0, 16, 1.6);

    for (const s of segs) {
      if (!s.plan || t < s.a - 0.14 || t >= s.b) continue;
      const alpha = clamp((t - (s.a - 0.14)) / 0.1) * clamp((s.b - t) / 0.08);
      const e = t < s.a ? 0 : s.ease((t - s.a) / (s.b - s.a));
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = k.accent;
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      for (let i = 0; i <= 20; i += 1) {
        const p = posOn(s, e + ((1 - e) * i) / 20);
        if (i === 0) ctx.moveTo(p.x, p.y + G);
        else ctx.lineTo(p.x, p.y + G);
      }
      ctx.stroke();
      ctx.setLineDash([]);
      const end = posOn(s, 1);
      ctx.strokeStyle = k.accent;
      ctx.lineWidth = 1.2;
      ctx.strokeRect(end.x - 3, end.y + G - 3, 6, 6);
      ctx.restore();
    }

    for (let n = 0; n < COUNT; n += 1) {
      const p = placeCenter(n);
      ring(ctx, p.x, p.y + BOX / 2, (t - releaseAt(n)) / 0.45, 22, k.accent, 1.3);
    }

    const done = t - finalRelease;
    if (done > 0) {
      const top = placeCenter(COUNT - 1);
      const mid = GROUND - (COUNT * BOX) / 2;
      target(ctx, k, TOWER_X, mid, 34, t, easeOut(clamp(done / 0.4)));
      ring(ctx, TOWER_X, mid, done / 0.9, 80, k.accent);
      ring(ctx, TOWER_X, mid, (done - 0.25) / 0.9, 80, k.accent);
      doneBadge(ctx, k, TOWER_X + 30, top.y - 22, easeOut(clamp((done - 0.15) / 0.3)));
    }
  };
}

export const armScene: Scene = {
  id: "arm",
  title: "Manipulator stacking",
  duration: DURATION,
  create,
};
