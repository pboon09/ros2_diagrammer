import { motion } from "framer-motion";
import { ArrowLeft } from "lucide-react";
import { strings } from "../i18n/strings.js";
import { motionTokens, springs, staggerContainer } from "./motion-tokens.js";

const item = {
  hidden: { opacity: 0, y: motionTokens.distance.md },
  visible: { opacity: 1, y: 0, transition: springs.gentle },
};

export function PrivacyView({ onBack }: { onBack: () => void }) {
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
            onClick={onBack}
            aria-label={strings.privacy.back}
            title={strings.privacy.back}
            whileHover={{ scale: motionTokens.scale.pop, x: -2 }}
            whileTap={{ scale: motionTokens.scale.press }}
            transition={springs.snappy}
          >
            <ArrowLeft size={17} />
          </motion.button>
        </header>

        <motion.main
          className="mx-auto w-full max-w-2xl flex-1 px-6 pb-16 md:px-12"
          variants={staggerContainer(0.07, 0.05)}
          initial="hidden"
          animate="visible"
        >
          <motion.h1
            variants={item}
            className="display mb-1 font-bold"
            style={{ fontSize: "clamp(28px, 4vw, 40px)", letterSpacing: "-0.02em" }}
          >
            {strings.privacy.title}
          </motion.h1>
          <motion.p
            variants={item}
            className="mono mb-8 text-[12px]"
            style={{ color: "var(--text-muted)" }}
          >
            {strings.privacy.updated}
          </motion.p>

          {strings.privacy.sections.map((section) => (
            <motion.section key={section.heading} variants={item} className="mb-6">
              <h2 className="display mb-1.5 text-[16px]">{section.heading}</h2>
              <p
                className="text-[14px] leading-relaxed"
                style={{ color: "var(--text-muted)" }}
              >
                {section.body}
              </p>
            </motion.section>
          ))}
        </motion.main>

        <footer className="site-footer">
          <p>
            <a href="https://github.com/pboon09" className="footer-link">
              {strings.copyright}
            </a>
          </p>
        </footer>
      </div>
    </div>
  );
}
