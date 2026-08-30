import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { useDocumentStore } from "./store/documentStore.js";
import { useUiStore } from "./ui/uiStore.js";
import { App } from "./App.tsx";
import "./index.css";

// Dev only: the app's own store instance, so a browser console (or an
// automated check) reads the same state React does. A dynamic import would
// create a second module instance holding an empty document.
if (import.meta.env.DEV) {
  const w = window as unknown as { __docStore: unknown; __uiStore: unknown };
  w.__docStore = useDocumentStore;
  w.__uiStore = useUiStore;
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
