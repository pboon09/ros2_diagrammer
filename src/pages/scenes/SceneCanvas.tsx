import { useEffect, useRef } from "react";
import { readPalette } from "./palette.ts";
import { HEIGHT, WIDTH, type Scene } from "./types.ts";

const HOLD_SECONDS = 1.2;
const LEAD_IN = 0.35;
const FINISH_HOLD = 0.7;

export function SceneCanvas({
  scene,
  loop = false,
  onDone,
  onProgress,
  className,
}: {
  scene: Scene;
  loop?: boolean;
  onDone?: () => void;
  onProgress?: (value: number) => void;
  className?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const doneRef = useRef(onDone);
  doneRef.current = onDone;
  const progressRef = useRef(onProgress);
  progressRef.current = onProgress;

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const ratio = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = WIDTH * ratio;
    canvas.height = HEIGHT * ratio;

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let palette = readPalette();
    let frame = scene.create();
    let start = performance.now();
    let raf = 0;
    let finished = false;
    let tick = 0;
    let reported = -1;
    const total = LEAD_IN + scene.duration + FINISH_HOLD;
    const report = (elapsed: number) => {
      const step = Math.min(50, Math.floor((elapsed / total) * 50));
      if (step === reported) return;
      reported = step;
      progressRef.current?.(step / 50);
    };

    const render = (t: number) => {
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.save();
      frame(ctx, t, palette);
      ctx.restore();
    };

    if (reduce) {
      for (let t = 0; t < scene.duration; t += 1 / 30) render(t);
      render(scene.duration);
      report(total);
      doneRef.current?.();
      return;
    }

    const step = (now: number) => {
      tick += 1;
      if (tick % 30 === 0) palette = readPalette();
      const t = Math.max(0, (now - start) / 1000 - LEAD_IN);
      if (!finished) report((now - start) / 1000);
      if (t < scene.duration) {
        render(t);
      } else {
        if (!finished) {
          render(Math.min(t, scene.duration + FINISH_HOLD));
          if (t < scene.duration + FINISH_HOLD) {
            raf = requestAnimationFrame(step);
            return;
          }
          finished = true;
          doneRef.current?.();
          if (!loop) return;
        }
        if (t > scene.duration + FINISH_HOLD + HOLD_SECONDS) {
          frame = scene.create();
          start = now;
          finished = false;
          reported = -1;
        }
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [scene, loop]);

  return (
    <canvas
      ref={canvasRef}
      className={`scene-canvas${className ? ` ${className}` : ""}`}
      style={{ aspectRatio: `${WIDTH} / ${HEIGHT}` }}
      role="img"
      aria-label={scene.title}
    />
  );
}
