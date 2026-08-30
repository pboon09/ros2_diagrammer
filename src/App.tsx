import { useEffect, useRef, useState } from "react";
import { strings } from "./i18n/strings.js";
import { EditorShell } from "./ui/EditorShell.tsx";
import { LandingView } from "./ui/LandingView.tsx";
import { LoadingView } from "./ui/LoadingView.tsx";
import { PrivacyView } from "./ui/PrivacyView.tsx";
import {
  loadInterfaceDatabase,
  type InterfaceDatabase,
} from "./ui/interfaceRegistry.js";
import { slugify, useRoute } from "./ui/router.js";
import {
  restoreDocument,
  startAutosave,
  useDocumentStore,
} from "./store/documentStore.js";

/**
 * Entering the editor always holds here for this long, warm cache or not, so
 * the transition into the workspace reads the same every time. Leaving the
 * editor is instant — the landing page has nothing to load.
 */
const LOAD_FLOOR_MS = 2000;
const LOAD_TIMEOUT_MS = 8000;

export function App() {
  const [route, navigate] = useRoute();
  const [database, setDatabase] = useState<InterfaceDatabase | null>(null);
  const [ready, setReady] = useState(false);
  const [status, setStatus] = useState<string>(strings.loading.interfaces);
  const [failed, setFailed] = useState(false);
  const [progress, setProgress] = useState(0);
  const documentName = useDocumentStore((s) => s.doc.document.name);

  useEffect(() => startAutosave(), []);

  /**
   * Runs once per visit to a design route. It must not be a dependency-driven
   * callback: re-creating it when `database` lands would start a second, warm
   * run that skips the floor and cuts the first run's loading screen short.
   */
  const started = useRef(false);

  // Leaving the editor arms the loading screen again for the next entry.
  useEffect(() => {
    if (route.kind === "design") return;
    started.current = false;
    setReady(false);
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
        setProgress(0.6);

        setStatus(strings.loading.workspace);
        await restoreDocument();
        setProgress(1);

        const elapsed = performance.now() - startedAt;
        if (elapsed < LOAD_FLOOR_MS) {
          await new Promise((resolve) =>
            setTimeout(resolve, LOAD_FLOOR_MS - elapsed),
          );
        }
        clearTimeout(timeout);
        setReady(true);
      } catch {
        clearTimeout(timeout);
        setFailed(true);
      }
    };

    void run();
  }, [route.kind, ready, database]);

  // Renaming the document renames its URL.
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
      return <LoadingView status={status} failed={failed} progress={progress} />;
    }
    return <EditorShell database={database} />;
  }

  return (
    <LandingView
      onOpenEditor={() => navigate({ kind: "design", slug: slugify(documentName) })}
      onOpenPrivacy={() => navigate({ kind: "privacy" })}
    />
  );
}
