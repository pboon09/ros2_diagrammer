import { Component, type ReactNode } from "react";
import { downloadText } from "../export/download.js";
import { haltSaving, readStoredRaw, setAsideStoredDocument } from "../store/documentStore.js";

interface State {
  error: Error | null;
  busy: boolean;
}

export class EditorErrorBoundary extends Component<{ children: ReactNode }, State> {
  override state: State = { error: null, busy: false };

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error };
  }

  override componentDidCatch() {
    haltSaving();
  }

  private download = async () => {
    const raw = await readStoredRaw().catch(() => null);
    if (raw) downloadText("saved-diagram.rosdiag.json", raw);
  };

  private startFresh = async () => {
    this.setState({ busy: true });
    await setAsideStoredDocument().catch(() => undefined);
    window.location.reload();
  };

  override render() {
    const { error, busy } = this.state;
    if (!error) return this.props.children;
    return (
      <div className="crash-page">
        <div className="crash-card">
          <strong className="crash-title">The editor could not open this diagram</strong>
          <p>
            Your saved diagram is still in this browser. Download it first so nothing is lost, then start with an empty
            diagram. The saved copy is also kept under Earlier versions, in the save status menu at the top of the editor.
          </p>
          <pre className="crash-detail mono">{error.message}</pre>
          <div className="crash-actions">
            <button type="button" className="btn" onClick={() => void this.download()}>
              Download saved diagram (.json)
            </button>
            <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void this.startFresh()}>
              Start with an empty diagram
            </button>
            <button type="button" className="btn" onClick={() => window.location.reload()}>
              Reload
            </button>
          </div>
        </div>
      </div>
    );
  }
}
