import { clamp, easeInOut, lerp, phase } from "./draw.ts";
import { easeOutBack } from "./fx.ts";
import { backdrop, doneBadge, ground, joint, link, outline, ring, target, tech, tfAxes, type Tech } from "./tech.ts";
import type { Frame, Scene } from "./types.ts";

const G = 205;
const DURATION = 4.6;
const BOX_X = 181;
const BOX = 28;
const X_START = 275;
const X_PICK = 215;
const X_END = 380;
const TBL_L = 406;
const TBL_R = 496;
const TBL_Y = G - 40;
const TARGET_X = 424;
const STEP = 0.24;
const SWING = 0.19;
const THIGH = 30;
const ARM = 24;
const HIP_H = 65;
const TORSO = 40;

const sm = (p: number) => {
  const c = clamp(p);
  return c * c * (3 - 2 * c);
};

const bump = (t: number, a: number, b: number) => Math.sin(Math.PI * phase(t, a, b));

function pelvisX(t: number) {
  if (t < 2.2) return lerp(X_START, X_PICK, sm(phase(t, 0.05, 0.95)));
  return lerp(X_PICK, X_END, sm(phase(t, 2.35, 3.75)));
}

function facing(t: number) {
  return t < 2.225 ? -1 : 1;
}

function yaw(t: number) {
  const s = -Math.cos(Math.PI * easeInOut(phase(t, 2.1, 2.35)));
  return Math.abs(s) < 0.05 ? (s < 0 ? -0.05 : 0.05) : s;
}

interface Step {
  foot: number;
  lift: number;
  land: number;
  from: number;
  to: number;
}

function planSteps(): Step[] {
  const steps: Step[] = [];
  const pos = [X_START - 5, X_START + 5];
  const segments = [
    { n: 4, start: 0, dir: -1, first: 1 },
    { n: 6, start: 2.3, dir: 1, first: 0 },
  ];
  for (const seg of segments) {
    for (let j = 0; j < seg.n; j += 1) {
      const foot = j % 2 === 0 ? seg.first : 1 - seg.first;
      const lift = seg.start + j * STEP;
      const land = lift + SWING;
      const off = j === seg.n - 1 ? 4 : j === seg.n - 2 ? -4 : 0;
      const to = pelvisX(land + 0.15) + seg.dir * off;
      steps.push({ foot, lift, land, from: pos[foot]!, to });
      pos[foot] = to;
    }
  }
  return steps;
}

interface Foot {
  x: number;
  lift: number;
  pitch: number;
}

function footAt(steps: Step[], i: number, t: number): Foot {
  let x = i === 0 ? X_START - 5 : X_START + 5;
  for (const s of steps) {
    if (s.foot !== i) continue;
    if (t >= s.land) {
      x = s.to;
      continue;
    }
    if (t > s.lift) {
      const u = (t - s.lift) / (s.land - s.lift);
      return { x: lerp(s.from, s.to, sm(u)), lift: 11 * Math.sin(Math.PI * u), pitch: 0.4 * Math.sin(2 * Math.PI * u) };
    }
    break;
  }
  return { x, lift: 0, pitch: 0 };
}

interface Limb {
  jx: number;
  jy: number;
  ex: number;
  ey: number;
}

function solve(hx: number, hy: number, tx: number, ty: number, l: number, px: number, py: number): Limb {
  const dx = tx - hx;
  const dy = ty - hy;
  const d = Math.max(Math.hypot(dx, dy), 0.5);
  const m = Math.min(d, l * 2 - 0.05);
  const ux = dx / d;
  const uy = dy / d;
  const h = Math.sqrt(Math.max(0, l * l - (m / 2) * (m / 2)));
  const mx = hx + (ux * m) / 2;
  const my = hy + (uy * m) / 2;
  const ax = mx - uy * h;
  const ay = my + ux * h;
  const bx = mx + uy * h;
  const by = my - ux * h;
  const useA = (ax - mx) * px + (ay - my) * py >= (bx - mx) * px + (by - my) * py;
  return { jx: useA ? ax : bx, jy: useA ? ay : by, ex: hx + ux * m, ey: hy + uy * m };
}

function dots(ctx: CanvasRenderingContext2D, color: string, r: number, pts: ReadonlyArray<readonly [number, number]>) {
  ctx.fillStyle = color;
  ctx.beginPath();
  for (const [x, y] of pts) {
    ctx.moveTo(x + r, y);
    ctx.arc(x, y, r, 0, Math.PI * 2);
  }
  ctx.fill();
}

function drawFoot(ctx: CanvasRenderingContext2D, k: Tech, x: number, y: number, pitch: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(pitch);
  ctx.beginPath();
  ctx.roundRect(-7, -2, 22, 10, 2.5);
  outline(ctx, k, k.panel2);
  ctx.strokeStyle = k.ink;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(-6, 7.5);
  ctx.lineTo(13, 7.5);
  ctx.stroke();
  ctx.strokeStyle = k.line;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(8, 0);
  ctx.lineTo(8, 5);
  ctx.stroke();
  ctx.restore();
}

function drawGripper(ctx: CanvasRenderingContext2D, k: Tech, ex: number, ey: number, wx: number, wy: number, gap: number) {
  const a = Math.atan2(wy - ey, wx - ex);
  ctx.save();
  ctx.translate(wx, wy);
  ctx.rotate(a);
  ctx.beginPath();
  ctx.roundRect(-1, -4.5, 8, 9, 2);
  outline(ctx, k, k.panel2, 1.3);
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.roundRect(6, side < 0 ? -gap - 2.6 : gap, 8, 2.6, 0.8);
    outline(ctx, k, k.panel, 1.2);
  }
  ctx.restore();
}

function drawArm(ctx: CanvasRenderingContext2D, k: Tech, sx: number, sy: number, tx: number, ty: number, gap: number, act: number, frame: boolean) {
  const dx = tx - sx;
  const dy = ty - sy;
  const d = Math.max(Math.hypot(dx, dy), 1);
  const wxT = tx - (dx / d) * 10;
  const wyT = ty - (dy / d) * 10;
  const a = solve(sx, sy, wxT, wyT, ARM, -1, 0.4);
  link(ctx, k, sx, sy, a.jx, a.jy, 4.2);
  link(ctx, k, a.jx, a.jy, a.ex, a.ey, 3.6);
  const ang = Math.atan2(a.ey - a.jy, a.ex - a.jx);
  drawGripper(ctx, k, a.jx, a.jy, a.ex, a.ey, gap);
  joint(ctx, k, a.jx, a.jy, 3.6, act);
  if (frame) tfAxes(ctx, k, a.ex + Math.cos(ang) * 8, a.ey + Math.sin(ang) * 8, ang, 13, 1.4);
}

function drawBox(ctx: CanvasRenderingContext2D, k: Tech, cx: number, cy: number) {
  const h = BOX / 2;
  ctx.beginPath();
  ctx.rect(cx - h, cy - h, BOX, BOX);
  outline(ctx, k, k.panel2);
  ctx.strokeStyle = k.line;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(cx - 3, cy - h);
  ctx.lineTo(cx - 3, cy - h + 7);
  ctx.moveTo(cx + 3, cy - h);
  ctx.lineTo(cx + 3, cy - h + 7);
  ctx.stroke();
  ctx.beginPath();
  ctx.rect(cx - 10, cy + 1, 15, 9);
  ctx.fillStyle = k.panel;
  ctx.fill();
  ctx.strokeStyle = k.ink;
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.strokeStyle = k.muted;
  ctx.beginPath();
  for (let i = 0; i < 6; i += 1) {
    ctx.moveTo(cx - 8 + i * 2 + 0.5, cy + 3);
    ctx.lineTo(cx - 8 + i * 2 + 0.5, cy + 8);
  }
  ctx.stroke();
  dots(ctx, k.subtle, 1, [[cx - h + 3, cy - h + 3], [cx + h - 3, cy - h + 3], [cx - h + 3, cy + h - 3], [cx + h - 3, cy + h - 3]]);
}

function drawTable(ctx: CanvasRenderingContext2D, k: Tech) {
  for (const x of [TBL_L + 6, TBL_R - 12]) {
    ctx.beginPath();
    ctx.rect(x, TBL_Y + 7, 6, G - TBL_Y - 7);
    outline(ctx, k, k.panel2);
  }
  ctx.strokeStyle = k.line;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(TBL_L + 12, TBL_Y + 12);
  ctx.lineTo(TBL_R - 12, G - 14);
  ctx.moveTo(TBL_R - 12, TBL_Y + 12);
  ctx.lineTo(TBL_L + 12, G - 14);
  ctx.stroke();
  ctx.beginPath();
  ctx.rect(TBL_L, TBL_Y, TBL_R - TBL_L, 7);
  outline(ctx, k, k.panel);
  const bolts: [number, number][] = [];
  for (let x = TBL_L + 8; x < TBL_R - 4; x += 20) bolts.push([x, TBL_Y + 3.5]);
  dots(ctx, k.subtle, 1, bolts);
}

function drawTorso(ctx: CanvasRenderingContext2D, k: Tech, act: number) {
  ctx.beginPath();
  ctx.roundRect(-18, -39, 8, 24, 2);
  outline(ctx, k, k.panel2, 1.3);
  ctx.strokeStyle = k.line;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-16, -33);
  ctx.lineTo(-12, -33);
  ctx.moveTo(-16, -29);
  ctx.lineTo(-12, -29);
  ctx.stroke();
  ctx.beginPath();
  ctx.roundRect(-8.5, -12, 17, 18, 3);
  outline(ctx, k, k.panel2);
  ctx.beginPath();
  ctx.roundRect(-11, -46, 22, 36, 5);
  outline(ctx, k, k.panel);
  ctx.strokeStyle = k.line;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-11, -22);
  ctx.lineTo(11, -22);
  ctx.moveTo(-11, -34);
  ctx.lineTo(11, -34);
  ctx.moveTo(2, -34);
  ctx.lineTo(2, -22);
  ctx.stroke();
  ctx.beginPath();
  ctx.roundRect(4, -31, 5, 6, 1);
  ctx.strokeStyle = k.muted;
  ctx.stroke();
  dots(ctx, k.subtle, 1, [[-7.5, -42], [7.5, -42], [-7.5, -14], [7.5, -14]]);
  dots(ctx, act > 0.05 ? k.accent : k.line, 1.6, [[-5, -28]]);
}

function drawHead(ctx: CanvasRenderingContext2D, k: Tech, scan: number) {
  ctx.beginPath();
  ctx.roundRect(-3, -8, 6, 9, 1.5);
  outline(ctx, k, k.panel2, 1.2);
  ctx.beginPath();
  ctx.roundRect(-8, -26, 16, 19, 5);
  outline(ctx, k, k.panel);
  ctx.beginPath();
  ctx.roundRect(-1, -21, 9.5, 7, 2);
  ctx.fillStyle = k.ink;
  ctx.fill();
  ctx.fillStyle = scan > 0.05 ? k.accent : k.muted;
  ctx.beginPath();
  ctx.arc(5.5, -17.5, 1.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = k.line;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-8, -10);
  ctx.lineTo(-1, -10);
  ctx.stroke();
}

function create(): Frame {
  const steps = planSteps();

  return (ctx, t, palette) => {
    const k = tech(palette);
    backdrop(ctx, k);
    ground(ctx, k, G);

    const X = pelvisX(t);
    const dir = facing(t);
    const s = yaw(t);

    const walkW = sm(phase(t, 0.05, 0.2)) * (1 - sm(phase(t, 0.85, 0.95))) + sm(phase(t, 2.35, 2.5)) * (1 - sm(phase(t, 3.65, 3.75)));
    const walkU = (t < 2.2 ? t / STEP : (t - 2.3) / STEP) % 1;

    const sq = easeInOut(phase(t, 0.95, 1.45)) * (1 - easeInOut(phase(t, 1.6, 2.1)));
    const pl = easeInOut(phase(t, 3.6, 3.95)) * (1 - easeInOut(phase(t, 4.2, 4.5)));
    const bob = walkW * 1.3 * Math.cos(2 * Math.PI * (walkU - 0.9));
    const hipX = -22 * sq - 2 * pl;
    const hipY = G - HIP_H + 29 * sq + 8 * pl + bob;
    const lean = 0.05 + 0.95 * sq + 0.25 * pl + walkW * 0.04;
    const ux = Math.sin(lean);
    const uy = -Math.cos(lean);
    const shx = hipX + ux * TORSO;
    const shy = hipY + uy * TORSO;

    const legAct = Math.max(bump(t, 0.95, 1.45), bump(t, 1.6, 2.1), bump(t, 3.6, 3.95) * 0.6, bump(t, 4.2, 4.5) * 0.6);
    const armAct = Math.max(bump(t, 1.0, 1.5), bump(t, 1.6, 2.1), bump(t, 3.6, 4.1), bump(t, 4.15, 4.5));
    const scan = Math.max(bump(t, 0.4, 1.7), bump(t, 2.3, 3.0));

    const f0 = footAt(steps, 0, t);
    const f1 = footAt(steps, 1, t);
    const a0 = { x: dir * (f0.x - X), y: G - 8 - f0.lift };
    const a1 = { x: dir * (f1.x - X), y: G - 8 - f1.lift };

    const e = easeInOut(phase(t, 1.6, 2.1));
    const eP = easeInOut(phase(t, 3.75, 4.05));
    let bx: number;
    let by: number;
    if (t < 1.6) {
      bx = X - BOX_X;
      by = G - BOX / 2;
    } else if (t < 3.75) {
      bx = lerp(X_PICK - BOX_X, 30, e);
      by = lerp(G - BOX / 2, G - 83, e) + bob * e - Math.sin(e * Math.PI) * 3;
    } else {
      bx = lerp(30, TARGET_X - X_END, eP);
      by = lerp(G - 83, TBL_Y - BOX / 2, eP) - Math.sin(eP * Math.PI) * 5;
    }

    const hw = easeInOut(phase(t, 0.95, 1.4)) * (1 - easeInOut(phase(t, 4.2, 4.5)));
    let gap = lerp(3, 5, phase(t, 0.95, 1.2));
    if (t > 1.45) gap = lerp(5, 1.3, sm(phase(t, 1.45, 1.6)));
    if (t > 4.05) gap = lerp(1.3, 5, sm(phase(t, 4.05, 4.2)));
    if (t > 4.2) gap = lerp(5, 2.5, sm(phase(t, 4.2, 4.5)));

    const swing = 0.3 * (a0.x - a1.x) * walkW;
    const hangN = { x: shx - swing + 2, y: shy + 46 };
    const hangF = { x: shx + swing + 2, y: shy + 46 };
    const handN = { x: lerp(hangN.x, bx - 3, hw), y: lerp(hangN.y, by - 3, hw) };
    const handF = { x: lerp(hangF.x, bx - 1, hw), y: lerp(hangF.y, by - 6, hw) };

    const tX = TARGET_X;
    const tReached = sm(phase(t, 4.2, 4.4));
    const tgtA = 1 - sm(phase(t, 4.05, 4.2));
    if (tgtA > 0) {
      ctx.save();
      ctx.globalAlpha = tgtA;
      ctx.strokeStyle = k.accent;
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 3]);
      ctx.lineDashOffset = -t * 12;
      ctx.beginPath();
      ctx.rect(tX - BOX / 2 - 2, TBL_Y - BOX - 4, BOX + 4, BOX + 4);
      ctx.stroke();
      ctx.restore();
    }
    drawTable(ctx, k);
    if (tReached > 0) target(ctx, k, tX, TBL_Y - BOX / 2, 26, t, tReached);

    for (const st of steps) {
      const a = sm(phase(t, 0, 0.3)) * (st.lift < 1 ? 1 : sm(phase(t, 1.5, 1.9))) * (1 - sm(phase(t, st.land - 0.02, st.land + 0.1)));
      if (a <= 0.01) continue;
      const hot = t > st.lift ? 1 : 0;
      const dx = st.lift < 1 ? -1 : 1;
      ctx.save();
      ctx.globalAlpha = a * 0.9;
      ctx.beginPath();
      ctx.rect(st.to + dx * 4 - 10, G + 3, 20, 5);
      ctx.fillStyle = hot ? k.accentSoft : k.accentFaint;
      ctx.fill();
      ctx.strokeStyle = k.accent;
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    ctx.translate(X, 0);
    ctx.scale(s, 1);

    const vis = bump(t, 0.4, 1.7);
    if (vis > 0 && t < 1.6) {
      const hdx = hipX + ux * 50 + ux * 0;
      const hdy = hipY + uy * 52 - 14;
      ctx.save();
      ctx.globalAlpha = vis;
      ctx.fillStyle = k.ray;
      ctx.beginPath();
      ctx.moveTo(hdx + 7, hdy);
      ctx.lineTo(bx - BOX / 2, by - BOX / 2);
      ctx.lineTo(bx - BOX / 2, by + BOX / 2);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = k.accent;
      ctx.lineWidth = 1.4;
      const l = 6;
      const x0 = bx - BOX / 2 - 3;
      const x1 = bx + BOX / 2 + 3;
      const y0 = by - BOX / 2 - 3;
      const y1 = by + BOX / 2 + 3;
      ctx.beginPath();
      ctx.moveTo(x0 + l, y0);
      ctx.lineTo(x0, y0);
      ctx.lineTo(x0, y0 + l);
      ctx.moveTo(x1 - l, y0);
      ctx.lineTo(x1, y0);
      ctx.lineTo(x1, y0 + l);
      ctx.moveTo(x0 + l, y1);
      ctx.lineTo(x0, y1);
      ctx.lineTo(x0, y1 - l);
      ctx.moveTo(x1 - l, y1);
      ctx.lineTo(x1, y1);
      ctx.lineTo(x1, y1 - l);
      ctx.stroke();
      ctx.restore();
    }

    const kneePole = [1, 0] as const;
    const leg1 = solve(hipX, hipY, a1.x, a1.y, THIGH, kneePole[0], kneePole[1]);
    const leg0 = solve(hipX, hipY, a0.x, a0.y, THIGH, kneePole[0], kneePole[1]);

    const farShade = (fn: () => void) => {
      ctx.save();
      ctx.globalAlpha = 1;
      fn();
      ctx.restore();
    };

    farShade(() => {
      drawFoot(ctx, k, a1.x, a1.y, f1.pitch);
      link(ctx, k, hipX, hipY, leg1.jx, leg1.jy, 5, k.panel2);
      link(ctx, k, leg1.jx, leg1.jy, a1.x, a1.y, 4, k.panel2);
      joint(ctx, k, leg1.jx, leg1.jy, 4.2, legAct);
      joint(ctx, k, a1.x, a1.y, 3, 0);
      drawArm(ctx, k, shx, shy, handF.x, handF.y, gap, armAct, false);
    });

    ctx.save();
    ctx.translate(hipX, hipY);
    ctx.rotate(lean);
    drawTorso(ctx, k, scan);
    ctx.save();
    ctx.translate(0, -46);
    ctx.rotate(-lean * 0.5 + lean * 0.05);
    drawHead(ctx, k, scan);
    ctx.restore();
    ctx.restore();

    drawFoot(ctx, k, a0.x, a0.y, f0.pitch);
    link(ctx, k, hipX, hipY, leg0.jx, leg0.jy, 5, k.panel);
    link(ctx, k, leg0.jx, leg0.jy, a0.x, a0.y, 4, k.panel);
    joint(ctx, k, leg0.jx, leg0.jy, 4.2, legAct);
    joint(ctx, k, a0.x, a0.y, 3, 0);
    joint(ctx, k, hipX, hipY, 5.5, legAct);

    drawBox(ctx, k, bx, by);

    drawArm(ctx, k, shx, shy, handN.x, handN.y, gap, armAct, true);
    joint(ctx, k, shx, shy, 5, armAct);
    tfAxes(ctx, k, hipX, hipY, 0, 18, 1.6);
    ctx.restore();

    ring(ctx, BOX_X, G - BOX / 2, (t - 1.5) / 0.45, 26, k.accent);
    ring(ctx, tX, TBL_Y, (t - 4.05) / 0.5, 34, k.accent);
    ring(ctx, tX, TBL_Y - BOX / 2, (t - 4.3) / 0.55, 42, k.accent);
    doneBadge(ctx, k, tX, TBL_Y - BOX - 20, easeOutBack(phase(t, 4.25, 4.55)));
  };
}

export const humanoidScene: Scene = { id: "humanoid", title: "Humanoid pick and place", duration: DURATION, create };
