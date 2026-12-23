import type { DiagramDocument } from "../model/types.js";
import { planWorkspace } from "../model/workspace.js";
import { buildZip } from "./zip.js";
import { downloadBlob } from "./download.js";

export function exportWorkspaceZip(
  doc: DiagramDocument,
  workspaceName: string,
) {
  const plan = planWorkspace(doc, workspaceName);
  const blob = buildZip(plan.files);
  downloadBlob(`${workspaceName}.zip`, blob);
}
