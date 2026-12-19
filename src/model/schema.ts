import { z } from "zod";
import { computeDerivedEdges } from "./autoConnect.js";
import type { EdgeOverrides, DiagramDocument } from "./types.js";

const vec2 = z.object({ x: z.number(), y: z.number() });
const size = z.object({ width: z.number(), height: z.number() });

const endpointRole = z.enum([
  "publisher",
  "subscriber",
  "serviceServer",
  "serviceClient",
  "actionServer",
  "actionClient",
]);

const sectionVisibility = z.enum(["auto", "always", "never"]);
// Old documents name shapes that no longer exist; they all open as step now.
const edgeShape = z.enum(["straight", "step", "smoothstep", "bezier"]).transform(() => "step" as const);
const handleSide = z.enum(["auto", "left", "right", "top", "bottom"]);

const arrowStyle = z.enum(["none", "open", "filled"]);

const edgeVisual = z
  .object({
    shape: edgeShape.optional(),
    color: z.string().optional(),
    strokeWidth: z.number().optional(),
    lineStyle: z.enum(["solid", "dashed", "dotted"]).optional(),
    dashed: z.boolean().optional(),
    arrowStartStyle: arrowStyle.optional(),
    arrowEndStyle: arrowStyle.optional(),
    arrowStart: z.boolean().optional(),
    arrowEnd: z.boolean().optional(),
    segmentOffsets: z.array(z.number()).optional(),
    waypoints: z.array(vec2).optional(),
    sourceHandle: handleSide.optional(),
    targetHandle: handleSide.optional(),
    sourceOffset: z.number().optional(),
    targetOffset: z.number().optional(),
    label: z.string().nullable().optional(),
    labelPosition: z.number().optional(),
    hidden: z.boolean().optional(),
  })
  .strict();

const interfaceBlock = z.object({
  fields: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      type: z.string(),
      array: z.object({
        mode: z.enum(["none", "unbounded", "fixed", "bounded"]),
        size: z.number().optional(),
      }),
      defaultValue: z.string().nullable(),
      comment: z.string(),
    }),
  ),
  constants: z.array(
    z.object({
      id: z.string(),
      type: z.string(),
      name: z.string(),
      value: z.string(),
    }),
  ),
});

export const diagramDocumentSchema = z.object({
  $schema: z.string().optional(),
  formatVersion: z.literal(1),
  document: z.object({
    id: z.string(),
    name: z.string(),
    description: z.string(),
    rosDistro: z.string(),
    createdAt: z.string(),
    updatedAt: z.string(),
    appVersion: z.string(),
  }),
  settings: z.object({
    theme: z.enum(["light", "dark", "system"]),
    topicNameDisplay: z.enum(["resolved", "relative"]),
    showInterfacePackagePrefix: z.boolean(),
    autoConnectRequiresTypeMatch: z.boolean(),
    defaultEdgeShape: edgeShape,
    snapToGrid: z.boolean(),
    gridSize: z.number(),
    enabledInterfacePackages: z.array(z.string()),
    validationsEnabled: z.record(z.boolean()),
  }),
  packages: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      kind: z.enum(["pkg", "interface"]),
      description: z.string(),
      namespace: z.string(),
      buildType: z.enum(["ament_cmake", "ament_python"]),
      maintainer: z.object({ name: z.string(), email: z.string() }),
      license: z.string(),
      version: z.string(),
      visual: z.object({
        showFrame: z.boolean(),
        position: vec2,
        size,
        color: z.string(),
      }),
    }),
  ),
  nodes: z.array(
    z.object({
      id: z.string(),
      packageId: z.string().nullable(),
      executable: z.string(),
      nodeName: z.string(),
      namespaceOverride: z.string().nullable(),
      description: z.string(),
      language: z.enum(["python", "cpp", "both"]),
      parameters: z.array(
        z.object({
          id: z.string(),
          name: z.string(),
          type: z.string(),
          defaultValue: z.string().nullable(),
          description: z.string(),
        }),
      ),
      visual: z.object({
        position: vec2,
        width: z.number(),
        accentColor: z.string().nullable(),
        sectionVisibility: z.record(sectionVisibility),
        collapsed: z.boolean(),
      }),
    }),
  ),
  endpoints: z.array(
    z.object({
      id: z.string(),
      nodeId: z.string(),
      role: endpointRole,
      name: z.string(),
      nameScope: z.enum(["relative", "absolute", "private"]),
      interface: z.string(),
      note: z.string(),
    }),
  ),
  devices: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      category: z.string(),
      description: z.string(),
      imageAssetId: z.string().nullable(),
      visual: z.object({
        position: vec2,
        size,
        showLabel: z.boolean(),
        labelPosition: z.enum(["below", "above", "inside"]),
        frameStyle: z.enum(["none", "solid", "dashed"]),
      }),
    }),
  ),
  files: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      fileType: z.string(),
      description: z.string(),
      visual: z.object({
        position: vec2,
        size,
        color: z.string(),
        borderStyle: z.enum(["solid", "dashed"]),
      }),
    }),
  ),
  annotations: z.array(
    z.object({
      id: z.string(),
      // "arrow" is accepted so an older document still loads; it is dropped.
      kind: z.enum(["text", "image", "frame", "arrow"]),
      text: z.string(),
      imageAssetId: z.string().nullable(),
      visual: z.object({
        position: vec2,
        size,
        fontSize: z.number(),
        fontWeight: z.number(),
        fontStyle: z.enum(["normal", "italic"]).optional(),
        textDecoration: z.enum(["none", "underline"]).optional(),
        color: z.string(),
        align: z.enum(["left", "center", "right"]),
        fill: z.string(),
        borderColor: z.string(),
        borderStyle: z.enum(["none", "solid", "dashed"]),
        borderRadius: z.number(),
        rotation: z.number(),
        zIndex: z.number(),
        end: vec2.optional(),
        edge: edgeVisual.optional(),
      }),
    }),
  ),
  connections: z.array(
    z.object({
      id: z.string(),
      sourceElementId: z.string(),
      targetElementId: z.string(),
      communication: z.enum(["topic", "service", "action", "physical"]),
      label: z.string().nullable(),
      visual: edgeVisual,
      auto: z.boolean().optional(),
    }),
  ),
  /** Retired. Read only so an old file can be migrated into connections[]. */
  edgeOverrides: z.record(edgeVisual).optional(),
  customInterfaces: z.array(
    z.object({
      id: z.string(),
      packageId: z.string(),
      kind: z.enum(["msg", "srv", "action"]),
      name: z.string(),
      blocks: z.record(interfaceBlock),
    }),
  ),
  assets: z.record(
    z.object({
      mimeType: z.string(),
      dataUrl: z.string(),
      fileName: z.string(),
      byteSize: z.number(),
    }),
  ),
});

export interface ReadFailure {
  path: string;
  message: string;
}

/** Parses and validates. Returns actionable paths, never a stack trace. */
export function readDocument(
  json: string,
): { ok: true; document: DiagramDocument } | { ok: false; errors: ReadFailure[] } {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch (error) {
    return {
      ok: false,
      errors: [{ path: "(file)", message: (error as Error).message }],
    };
  }
  const parsed = diagramDocumentSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      errors: parsed.error.issues.map((issue) => ({
        path: issue.path.join(".") || "(root)",
        message: issue.message,
      })),
    };
  }
  return { ok: true, document: migrate(parsed.data as MigratableDocument) };
}

type MigratableDocument = DiagramDocument & { edgeOverrides?: EdgeOverrides };

/**
 * Node-to-node lines and free arrows were removed: relationships are read by
 * highlighting now, and there are no floating arrows. Old documents still open;
 * these entries are dropped, once, with a note in the console.
 */
function dropRetiredShapes(doc: DiagramDocument): DiagramDocument {
  const nodeIds = new Set(doc.nodes.map((n) => n.id));
  const connections = doc.connections.filter(
    // An automatic arrow's saved routing is the one node-to-node edge kept.
    (c) => c.auto === true || !(nodeIds.has(c.sourceElementId) && nodeIds.has(c.targetElementId)),
  );
  const annotations = doc.annotations.filter(
    (a) => (a.kind as string) !== "arrow",
  );
  const droppedConnections = doc.connections.length - connections.length;
  const droppedArrows = doc.annotations.length - annotations.length;
  if (droppedConnections || droppedArrows) {
    console.info(
      `Dropped ${droppedConnections} node-to-node connections and ${droppedArrows} free arrows: both were retired in favour of relationship highlighting.`,
    );
  }
  return { ...doc, connections, annotations };
}

/**
 * Edges used to be computed from matching topic names, with only the user's
 * visual tweaks persisted under edgeOverrides. Drawing is manual now, so an old
 * file is paired once more with the retired logic and the result is written out
 * as real connections — the diagram opens looking exactly as it did.
 */
function migrate(doc: MigratableDocument): DiagramDocument {
  const { edgeOverrides, ...rest } = doc;
  const dropped = dropRetiredShapes(rest);
  if (dropped.connections !== rest.connections || dropped.annotations !== rest.annotations) {
    Object.assign(rest, dropped);
  }
  if (!edgeOverrides || rest.connections.length > 0) return rest as DiagramDocument;

  const endpointsById = new Map(rest.endpoints.map((e) => [e.id, e]));
  const migrated = computeDerivedEdges(rest).map((edge, index) => {
    const override = edgeOverrides[edge.key] ?? {};
    return {
      id: `mig_${index}_${edge.sourceEndpointId}_${edge.targetEndpointId}`,
      sourceElementId: endpointsById.get(edge.sourceEndpointId)?.nodeId ?? edge.sourceNodeId,
      targetElementId: endpointsById.get(edge.targetEndpointId)?.nodeId ?? edge.targetNodeId,
      communication: edge.communication,
      label: override.label ?? null,
      visual: { ...override },
    };
  });

  // An override on a pair the naming no longer produces is dropped with it.
  return { ...rest, connections: migrated } as DiagramDocument;
}
