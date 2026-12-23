import { useEffect, useRef, useState } from "react";
import { strings } from "../i18n/strings.js";
import { EditorShell } from "../editor/EditorShell.tsx";
import { EditorErrorBoundary } from "./EditorErrorBoundary.tsx";
import { LandingView } from "../pages/LandingView.tsx";
import { LoadingView } from "../pages/LoadingView.tsx";
import { PrivacyView } from "../pages/PrivacyView.tsx";
import { pickScene } from "../pages/scenes/index.ts";
import {
  loadInterfaceDatabase,
  type InterfaceDatabase,
} from "../model/interfaceRegistry.js";
import { slugify, useRoute } from "./router.js";
import {
  restoreDocument,
  startAutosave,
  useDocumentStore,
} from "../store/documentStore.js";

const BAR_SETTLE_MS = 380;
const LOAD_TIMEOUT_MS = 8000;
const DATABASE_PROGRESS = 0.6;

export function App() {
  const [route, navigate] = useRoute();
  const [database, setDatabase] = useState<InterfaceDatabase | null>(null);
  const [ready, setReady] = useState(false);
  const [status, setStatus] = useState<string>(strings.loading.interfaces);
  const [failed, setFailed] = useState(false);
  const [progress, setProgress] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [sceneDone, setSceneDone] = useState(false);
  const [scene, setScene] = useState(pickScene);
  const documentName = useDocumentStore((s) => s.doc.document.name);

  useEffect(() => startAutosave(), []);

  const started = useRef(false);

  useEffect(() => {
    if (route.kind === "design") return;
    started.current = false;
    setReady(false);
    setLoaded(false);
    setSceneDone(false);
    setScene(pickScene());
    setProgress(0);
  }, [route.kind]);

  useEffect(() => {
    if (route.kind !== "design" || ready || started.current) return;
    started.current = true;

    const run = async () => {
      setFailed(false);
      const startedAt = performance.now();
      const timeout = setTimeout(() => setFailed(true), LOAD_TIMEOUT_MS);

      try {
        setStatus(strings.loading.interfaces);
        setDatabase(database ?? (await loadInterfaceDatabase()));
        setProgress(DATABASE_PROGRESS);

        setStatus(strings.loading.workspace);
        await restoreDocument();
        setProgress(1);

        await new Promise((resolve) => setTimeout(resolve, BAR_SETTLE_MS));
        clearTimeout(timeout);
        setLoaded(true);
      } catch {
        clearTimeout(timeout);
        setFailed(true);
      }
    };

    void run();
  }, [route.kind, ready, database]);

  useEffect(() => {
    if (loaded && sceneDone) setReady(true);
  }, [loaded, sceneDone]);

  useEffect(() => {
    if (route.kind !== "design" || !ready) return;
    const slug = slugify(documentName);
    if (slug !== route.slug) navigate({ kind: "design", slug }, true);
  }, [documentName, ready, route, navigate]);

  if (route.kind === "privacy") {
    return <PrivacyView onBack={() => navigate({ kind: "landing" })} />;
  }

  if (route.kind === "design") {
    if (!ready) {
      return (
        <LoadingView
          status={loaded ? strings.loading.ready : status}
          failed={failed}
          progress={progress}
          scene={scene}
          onSceneDone={() => setSceneDone(true)}
        />
      );
    }
    return (
      <EditorErrorBoundary>
        <EditorShell database={database} />
      </EditorErrorBoundary>
    );
  }

  return (
    <LandingView
      onOpenEditor={() => navigate({ kind: "design", slug: slugify(documentName) })}
      onOpenPrivacy={() => navigate({ kind: "privacy" })}
    />
  );
}
