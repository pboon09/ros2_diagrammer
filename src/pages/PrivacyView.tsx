import { strings } from "../i18n/strings.js";
import { ArrowLeft } from "../components/icons.tsx";

export function PrivacyView({ onBack }: { onBack: () => void }) {
  return (
    <div className="site">
      <header className="site-header">
        <button type="button" className="site-brand" onClick={onBack}>
          <ArrowLeft size={20} />
          {strings.privacy.back}
        </button>
      </header>
      <main className="prose-page">
        <h1>{strings.privacy.title}</h1>
        <p className="mono" style={{ fontSize: 12 }}>
          {strings.privacy.updated}
        </p>
        {strings.privacy.sections.map((section) => (
          <section key={section.heading}>
            <h2>{section.heading}</h2>
            <p>{section.body}</p>
          </section>
        ))}
      </main>
      <footer className="landing-footer">
        <a href="https://github.com/pboon09" className="footer-link">
          {strings.copyright}
        </a>
      </footer>
    </div>
  );
}
