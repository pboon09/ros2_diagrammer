import { strings } from "../i18n/strings.js";
import { ArrowRight, Moon, Sun } from "../components/icons.tsx";
import { useTheme } from "../store/useTheme.js";

export function SceneBackdrop() {
  return (
    <>
      <div className="scene" aria-hidden>
        <span className="scene-glow scene-glow-1" />
        <span className="scene-glow scene-glow-2" />
      </div>
      <div className="landing-grid" />
    </>
  );
}

export function LandingView({
  onOpenEditor,
  onOpenPrivacy,
}: {
  onOpenEditor: () => void;
  onOpenPrivacy: () => void;
}) {
  const { cycle, resolved } = useTheme();
  const ThemeIcon = resolved === "dark" ? Moon : Sun;

  return (
    <div className="landing">
      <SceneBackdrop />

      <div className="landing-inner">
        <header className="landing-header">
          <button
            type="button"
            className="theme-toggle"
            onClick={cycle}
            aria-label="Switch light / dark"
            title="Switch light / dark"
          >
            <ThemeIcon size={17} />
          </button>
        </header>

        <main className="landing-main">
          <img
            src={`${import.meta.env.BASE_URL}logo-wide.png`}
            alt={strings.appName}
            className="logo-mark rise"
            style={{ animationDelay: "100ms" }}
          />
          <h1 className="landing-title rise" style={{ animationDelay: "200ms" }}>
            Design your ROS2 system
            <br />
            before you build it in <span className="headline-underline">code</span>.
          </h1>
          <p className="landing-lede rise" style={{ animationDelay: "300ms" }}>
            {strings.heroShort}
          </p>
          <button
            type="button"
            className="btn-hero rise"
            style={{ animationDelay: "400ms" }}
            onClick={onOpenEditor}
          >
            {strings.start}
            <ArrowRight size={16} />
          </button>
        </main>

        <footer className="landing-footer">
          <p>
            <a href="https://github.com/pboon09" className="footer-link">
              {strings.copyright}
            </a>
          </p>
          <p>
            <button type="button" className="footer-link" onClick={onOpenPrivacy}>
              {strings.privacyLink}
            </button>
          </p>
        </footer>
      </div>
    </div>
  );
}
