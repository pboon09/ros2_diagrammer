import { useCallback } from "react";
import type { DiagramDocument, Vec2 } from "../model/types.js";
import { importLocalDatabase, type ImportSummary } from "../model/interfaceRegistry.js";
import { importDocumentJson } from "../export/io.js";
import { transaction, useDocumentStore } from "../store/documentStore.js";
import { isEmptyDocument } from "../store/emptyDocument.js";
import { INTERFACE_DRAG_TYPE } from "../panels/interfaces/InterfacesPanel.tsx";
import { insertLibraryItem, LIBRARY_DRAG_TYPE } from "../panels/library/catalog.ts";
import type { useCommands } from "./commands.js";
import { ingestImage, placeAt } from "./placement.js";

export function useFileImport(
  c: ReturnType<typeof useCommands>,
  onImported: (summary: ImportSummary) => Promise<void>,
  setToast: (message: string | null) => void,
  setMergeCandidate: (doc: DiagramDocument | null) => void,
) {
  const handleFile = useCallback(async (file: File, position: Vec2) => {
    if (file.type.startsWith("image/")) {
      await ingestImage(file, position);
      return;
    }
    const text = await file.text();
    if (file.name.includes("interfaces") || file.name.startsWith("my_")) {
      try {
        await onImported(await importLocalDatabase(text));
      } catch (error) {
        setToast((error as Error).message);
      }
      return;
    }
    const result = await importDocumentJson(text);
    if (!result.ok) {
      setToast(`${result.errors[0]?.path}: ${result.errors[0]?.message}`);
      return;
    }
    if (isEmptyDocument(useDocumentStore.getState().doc)) {
      useDocumentStore.getState().replaceDocument(result.document);
      return;
    }
    setMergeCandidate(result.document);
  }, [onImported, setToast, setMergeCandidate]);

  const openFile = useCallback(() => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".json,application/json";
    input.onchange = () => {
      const file = input.files?.[0];
      if (file) void handleFile(file, c.centre());
    };
    input.click();
  }, [handleFile, c]);

  return { handleFile, openFile };
}

export function makeCanvasDrop(
  screenToFlowPosition: (p: Vec2) => Vec2,
  addEndpoint: ReturnType<typeof useDocumentStore.getState>["addEndpoint"],
  handleFile: (file: File, position: Vec2) => Promise<void>,
) {
  return (event: React.DragEvent<HTMLElement>) => {
    event.preventDefault();
    const at = screenToFlowPosition({ x: event.clientX, y: event.clientY });
    const libraryId = event.dataTransfer.getData(LIBRARY_DRAG_TYPE);
    if (libraryId) {
      insertLibraryItem(libraryId, at);
      return;
    }
    const interfaceType = event.dataTransfer.getData(INTERFACE_DRAG_TYPE);
    if (interfaceType) {
      const card = (event.target as HTMLElement).closest<HTMLElement>(".react-flow__node-rosNode");
      if (card) {
        const box = card.getBoundingClientRect();
        const role = event.clientY < box.top + box.height / 2 ? "publisher" : "subscriber";
        const id = card.getAttribute("data-id");
        if (id) addEndpoint(id, role, { interface: interfaceType });
      } else {
        transaction(() => {
          const nodeId = placeAt("node", at);
          addEndpoint(nodeId, "publisher", { interface: interfaceType });
        });
      }
      return;
    }
    const file = event.dataTransfer.files[0];
    if (file) void handleFile(file, at);
  };
}
