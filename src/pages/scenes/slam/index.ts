import { clamp, easeInOut, easeOut, phase } from "../draw.ts";
import { backdrop, doneBadge, outline, ring, target, tech, tfAxes, type Tech } from "../tech.ts";
import type { Frame, Scene } from "../types.ts";
import { CELL, COLS, FREE, OCCUPIED, ROWS, createGrid, integrateRay } from "./grid.ts";
import { ROUTE_LENGTH, poseAt, type Pose } from "./robot.ts";
import { ROUTE, castRay, type Point } from "./world.ts";

const RAYS = 120;
const RANGE = 120;
const DRIVE_START = 0.15;
const DRIVE_END = 3.4;
const DURATION = 4.2;

function distanceAt(t: number) {
  return ROUTE_LENGTH * easeInOut(phase(t, DRIVE_START, DRIVE_END)) * 0.999;
}

function drawRobot(ctx: CanvasRenderingContext2D, k: Tech, pose: Pose, t: number, spin: number) {
  ctx.save();
  ctx.translate(pose.x, pose.y);
  ctx.rotate(pose.heading);
  ctx.fillStyle = k.ink;
  ctx.beginPath();
  ctx.roundRect(-6, -15.5, 12, 4, 1.2);
  ctx.roundRect(-6, 11.5, 12, 4, 1.2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, 0, 13, 0, Math.PI * 2);
  outline(ctx, k);
  ctx.beginPath();
  ctx.arc(-9, 0, 2, 0, Math.PI * 2);
  ctx.fillStyle = k.line;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(1, 0, 5.5, 0, Math.PI * 2);
  outline(ctx, k, k.panel2, 1.2);
  ctx.strokeStyle = k.accent;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(1, 0);
  ctx.lineTo(1 + Math.cos(spin) * 5, Math.sin(spin) * 5);
  ctx.stroke();
  ctx.fillStyle = k.accent;
  ctx.beginPath();
  ctx.moveTo(13.5, 0);
  ctx.lineTo(9, -3.2);
  ctx.lineTo(9, 3.2);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  void t;
}

function create(): Frame {
  const grid = createGrid();
  const trail: Point[] = [];
  let pose: Pose | null = null;
  let lastT = 0;
  let hits: Point[] = [];
  const goal = ROUTE[ROUTE.length - 1]!;

  return (ctx, t, palette) => {
    const k = tech(palette);
    const steps = Math.max(1, Math.ceil((t - lastT) / (1 / 60)));
    for (let s = 1; s <= steps; s += 1) {
      const time = lastT + ((t - lastT) * s) / steps;
      pose = poseAt(distanceAt(time), pose);
      const last = trail[trail.length - 1];
      if (!last || Math.hypot(last.x - pose.x, last.y - pose.y) > 3) trail.push({ x: pose.x, y: pose.y });
      if (time > DRIVE_END + 0.1) continue;
      const origin = { x: pose.x, y: pose.y };
      const frameHits: Point[] = [];
      for (let i = 0; i < RAYS; i += 1) {
        const angle = (i / RAYS) * Math.PI * 2 + time * 2.2;
        const distance = castRay(origin, angle, RANGE);
        const hit = distance < RANGE;
        integrateRay(grid, origin, angle, distance, hit, time);
        if (hit && s === steps) frameHits.push({ x: origin.x + Math.cos(angle) * distance, y: origin.y + Math.sin(angle) * distance });
      }
      if (s === steps) hits = frameHits;
    }
    lastT = t;
    if (!pose) pose = poseAt(0, null);
    const driving = t < DRIVE_END + 0.1;
    const done = t - DRIVE_END;

    backdrop(ctx, k);

    ctx.fillStyle = k.panel;
    for (let r = 0; r < ROWS; r += 1) {
      for (let c = 0; c < COLS; c += 1) {
        const i = r * COLS + c;
        if (grid.state[i] !== FREE) continue;
        ctx.globalAlpha = 0.35 + 0.65 * clamp((t - grid.seen[i]!) / 0.4);
        ctx.fillRect(c * CELL, r * CELL, CELL + 0.5, CELL + 0.5);
      }
    }
    ctx.fillStyle = k.ink;
    for (let r = 0; r < ROWS; r += 1) {
      for (let c = 0; c < COLS; c += 1) {
        const i = r * COLS + c;
        if (grid.state[i] !== OCCUPIED) continue;
        const age = clamp((t - grid.seen[i]!) / 0.3);
        ctx.globalAlpha = age;
        ctx.fillRect(c * CELL, r * CELL, CELL + 0.5, CELL + 0.5);
      }
    }
    ctx.globalAlpha = 1;

    target(ctx, k, goal.x, goal.y, 16, t, clamp(done / 0.3));

    ctx.strokeStyle = k.accent;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    trail.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.stroke();
    ctx.setLineDash([]);

    if (driving) {
      ctx.strokeStyle = k.ray;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (const h of hits) {
        ctx.moveTo(pose.x, pose.y);
        ctx.lineTo(h.x, h.y);
      }
      ctx.stroke();
      ctx.fillStyle = k.accent;
      for (const h of hits) ctx.fillRect(h.x - 1.2, h.y - 1.2, 2.4, 2.4);
    }

    tfAxes(ctx, k, 28, 232, 0, 16);
    drawRobot(ctx, k, pose, t, t * 18);
    tfAxes(ctx, k, pose.x, pose.y, pose.heading, 22, 1.8);

    if (done > 0) {
      ring(ctx, pose.x, pose.y, done / 0.9, 70, k.accent);
      ring(ctx, pose.x, pose.y, (done - 0.25) / 0.9, 70, k.accent);
      doneBadge(ctx, k, pose.x + 20, pose.y - 20, easeOut(clamp((done - 0.15) / 0.3)));
    }
  };
}

export const slamScene: Scene = {
  id: "slam",
  title: "SLAM mapping",
  duration: DURATION,
  create,
};
