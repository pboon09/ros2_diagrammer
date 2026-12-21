import { useState } from "react";
import { strings } from "../i18n/strings.js";
import { SceneCanvas } from "./scenes/SceneCanvas.tsx";
import type { Scene } from "./scenes/types.ts";

export function LoadingView({
  status,
  failed,
  progress,
  scene,
  onSceneDone,
}: {
  status: string;
  failed: boolean;
  progress: number;
  scene: Scene;
  onSceneDone?: () => void;
}) {
  const [played, setPlayed] = useState(0);
  const percent = Math.min(100, Math.max(0, Math.round(Math.min(progress, played) * 100)));

  return (
    <div className="landing loading-screen" role="status" aria-live="polite">
      <div className="scene" aria-hidden>
        <span className="scene-glow scene-glow-1" />
        <span className="scene-glow scene-glow-2" />
      </div>
      <div className="landing-grid" />

      <div className="canvas-frame rise">
        <div className="canvas-bar">
          <span className="window-dot" />
          <span className="window-dot" />
          <span className="window-dot" />
        </div>

        <div className="canvas-body loading-body">
          {failed ? null : <SceneCanvas scene={scene} onProgress={setPlayed} {...(onSceneDone ? { onDone: onSceneDone } : {})} />}
          <div className="loading-name">{strings.appName}</div>
          {failed ? <div className="loading-status is-failed">{strings.loading.failed}</div> : null}
          {failed ? (
            <button type="button" className="btn-hero" onClick={() => window.location.reload()}>
              Reload
            </button>
          ) : (
            <div
              className="progress"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={percent}
              aria-label={status}
            >
              <div className="progress-fill" style={{ transform: `scaleX(${Math.max(0.06, percent / 100)})` }} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
