import { useDocumentStore } from "../../store/documentStore.js";
import { type InterfaceDatabase } from "../../model/interfaceRegistry.js";
import { DocumentProperties } from "./DocumentProperties.tsx";
import { MultiProperties } from "./MultiProperties.tsx";
import { PackageProperties } from "./PackageProperties.tsx";
import { NodeProperties } from "./NodeProperties.tsx";
import { ShapeProperties } from "./ShapeProperties.tsx";
import { AnnotationProperties } from "./AnnotationProperties.tsx";
import { EdgeInspector } from "./EdgeInspector.tsx";

export function Inspector({ database }: { database: InterfaceDatabase | null }) {
  const doc = useDocumentStore((s) => s.doc);
  const selection = useDocumentStore((s) => s.selection);

  if (selection.length === 0) return <DocumentProperties />;
  if (selection.length > 1) return <MultiProperties ids={selection} />;

  const id = selection[0]!;
  if (doc.packages.some((p) => p.id === id)) return <PackageProperties id={id} />;
  if (doc.nodes.some((n) => n.id === id)) return <NodeProperties id={id} database={database} />;
  if (doc.devices.some((d) => d.id === id) || doc.files.some((f) => f.id === id)) return <ShapeProperties id={id} />;
  if (doc.annotations.some((a) => a.id === id)) return <AnnotationProperties id={id} />;
  return <EdgeInspector edgeKey={id} />;
}
