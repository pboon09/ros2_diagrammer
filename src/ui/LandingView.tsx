import { motion } from "framer-motion";
import { Moon, Sun } from "lucide-react";
import { strings } from "../i18n/strings.js";
import { motionTokens, springs, staggerContainer } from "./motion-tokens.js";
import { useTheme } from "./useTheme.js";

const item = {
  hidden: { opacity: 0, y: motionTokens.distance.md },
  visible: { opacity: 1, y: 0, transition: springs.gentle },
};

const THEME_ICON = { light: Sun, dark: Moon };

export function LandingView({
  onOpenEditor,
  onOpenPrivacy,
}: {
  onOpenEditor: () => void;
  onOpenPrivacy: () => void;
}) {
  const { cycle, choice } = useTheme();
  const ThemeIcon = THEME_ICON[choice];

  return (
    <div
      className="relative min-h-screen w-full overflow-x-hidden"
      style={{ background: "var(--bg-canvas)", color: "var(--text)" }}
    >
      <div className="scene" aria-hidden>
        <span className="scene-glow scene-glow-1" />
        <span className="scene-glow scene-glow-2" />
      </div>
      <div className="landing-grid" />

      <div className="relative flex min-h-screen flex-col">
        <header className="shrink-0 px-6 py-6 md:px-12">
          <motion.button
            className="theme-toggle"
            onClick={cycle}
            aria-label={`Theme: ${choice}. Click to change.`}
            title={`Theme: ${choice}`}
            whileHover={{ scale: motionTokens.scale.pop, rotate: 12 }}
            whileTap={{ scale: motionTokens.scale.press }}
            transition={springs.snappy}
          >
            <ThemeIcon size={17} />
          </motion.button>
        </header>

        <motion.main
          className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center gap-5 px-6 pb-16 text-center"
          variants={staggerContainer(0.1, 0.1)}
          initial="hidden"
          animate="visible"
        >
          <motion.div variants={item} className="w-full">
            <motion.img
              src={`${import.meta.env.BASE_URL}logo-wide.png`}
              alt={strings.appName}
              className="logo-mark"
              whileHover={{ scale: 1.05, y: -3 }}
              transition={springs.gentle}
            />
          </motion.div>

          <motion.h1
            variants={item}
            className="display font-bold"
            style={{
              fontSize: "clamp(30px, 5vw, 50px)",
              lineHeight: 1.06,
              letterSpacing: "-0.025em",
            }}
          >
            Design your ROS2 system
            <br />
            before you build it in{" "}
            <span className="headline-underline">code</span>.
          </motion.h1>

          <motion.p
            variants={item}
            className="max-w-[54ch] text-[15px] leading-relaxed"
            style={{ color: "var(--text-muted)" }}
          >
            {strings.heroShort}
          </motion.p>

          <motion.button
            variants={item}
            className="btn-hero"
            onClick={onOpenEditor}
            whileHover={{ scale: motionTokens.scale.pop }}
            whileTap={{ scale: motionTokens.scale.press }}
            transition={springs.snappy}
          >
            {strings.start}
            <svg width="15" height="15" viewBox="0 0 15 15" fill="none" aria-hidden>
              <path
                d="M3 7.5h9M8 3l4.5 4.5L8 12"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </motion.button>
        </motion.main>

        <footer className="site-footer">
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
