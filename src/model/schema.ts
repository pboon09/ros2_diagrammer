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
const edgeShape = z.enum(["straight", "step", "smoothstep", "bezier"]).transform(() => "step" as const);
const handleSide = z.enum(["auto", "left", "right", "top", "bottom"]);

const arrowStyle = z.enum(["none", "open", "filled"]);

const qosProfile = z.object({
  preset: z.enum([
    "default",
    "sensor_data",
    "services_default",
    "parameters",
    "system_default",
    "custom",
  ]),
  reliability: z.enum(["reliable", "best_effort"]),
  durability: z.enum(["volatile", "transient_local"]),
  history: z.enum(["keep_last", "keep_all"]),
  depth: z.number(),
});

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
    sourcePinned: z.boolean().optional(),
    targetPinned: z.boolean().optional(),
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
    lineArrows: z.enum(["flow", "both", "none"]).optional(),
  }),
  lineLayout: z
    .object({
      sides: z.record(z.enum(["left", "right"])),
      routes: z.record(z.array(vec2)).default({}),
      routeEnds: z.record(vec2).optional(),
    })
    .optional(),
  arrangement: z
    .object({
      groups: z.array(z.array(z.string())).default([]),
      locked: z.array(z.string()).default([]),
    })
    .optional(),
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
      language: z.preprocess((value) => (value === "both" ? "cpp" : value), z.enum(["python", "cpp"])),
      parameters: z.array(
        z.object({
          id: z.string(),
          name: z.string(),
          type: z.string(),
          defaultValue: z.string().nullable(),
          description: z.string(),
        }),
      ),
      kind: z.enum(["regular", "lifecycle", "component"]).optional(),
      remappings: z
        .array(z.object({ id: z.string(), from: z.string(), to: z.string() }))
        .optional(),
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
      qos: qosProfile.optional(),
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
      packageId: z.string().nullable().optional(),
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

function dropRetiredShapes(doc: DiagramDocument): DiagramDocument {
  const nodeIds = new Set(doc.nodes.map((n) => n.id));
  const connections = doc.connections.filter(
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

  return { ...rest, connections: migrated } as DiagramDocument;
}
