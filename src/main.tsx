import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { useDocumentStore } from "./store/documentStore.js";
import { useUiStore } from "./store/uiStore.js";
import { App } from "./app/App.tsx";
import "./styles/index.css";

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
