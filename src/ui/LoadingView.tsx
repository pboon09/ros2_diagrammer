import { motion, useReducedMotion } from "framer-motion";
import { strings } from "../i18n/strings.js";
import { Gears } from "./Gears.tsx";
import { motionTokens, springs } from "./motion-tokens.js";

export function LoadingView({
  status,
  failed,
  progress,
}: {
  status: string;
  failed: boolean;
  progress: number;
}) {
  const reduce = useReducedMotion();

  return (
    <div
      className="relative flex min-h-screen w-full items-center justify-center overflow-hidden"
      style={{ background: "var(--bg-canvas)" }}
      role="status"
      aria-live="polite"
    >
      <div className="scene" aria-hidden>
        <span className="scene-glow scene-glow-1" />
        <span className="scene-glow scene-glow-2" />
      </div>
      <div className="landing-grid" />

      <motion.div
        initial={{ opacity: 0, y: motionTokens.distance.sm }}
        animate={{ opacity: 1, y: 0 }}
        transition={springs.gentle}
        className="canvas-frame relative"
        style={{ width: "min(92vw, 372px)" }}
      >
        <div className="canvas-bar">
          <span className="window-dot" />
          <span className="window-dot" />
          <span className="window-dot" />
          <span
            className="ml-2 text-[11px] tracking-wide"
            style={{ color: "var(--text-muted)" }}
          >
            opening workspace
          </span>
        </div>

        <div className="canvas-body flex flex-col items-center gap-4" style={{ paddingBlock: 28 }}>
          <Gears />

          <div
            className="display text-[20px]"
            style={{ letterSpacing: "0.01em", fontWeight: 600 }}
          >
            {strings.appName}
          </div>

          <div
            className="h-5 text-[13px] text-center"
            style={{ color: failed ? "var(--error)" : "var(--text-muted)" }}
          >
            {failed ? strings.loading.failed : status}
          </div>

          <div className="progress">
            <motion.div
              className="progress-fill"
              initial={{ width: "8%" }}
              animate={{ width: `${Math.max(8, Math.round(progress * 100))}%` }}
              transition={
                reduce
                  ? { duration: 0 }
                  : { duration: motionTokens.duration.slow, ease: motionTokens.easing.smooth }
              }
            />
          </div>
        </div>
      </motion.div>
    </div>
  );
}
