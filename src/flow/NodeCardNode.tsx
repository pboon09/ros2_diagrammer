import { memo, useMemo, useState } from "react";
import { useDocumentStore } from "../store/documentStore.js";
import { InlineEdit } from "./InlineEdit.tsx";
import { Handles } from "./OtherNodes.tsx";
import { TransformOverlay } from "./TransformOverlay.tsx";
import { Handle, Position, type NodeProps } from "@xyflow/react";
import { strings } from "../i18n/strings.js";
import { resolveEndpointName } from "../model/resolve.js";
import type { Endpoint, EndpointRole, Package, RosNode } from "../model/types.js";
import { ROLE_ORDER, roleColor, shortType } from "./roles.js";

export interface NodeCardData extends Record<string, unknown> {
  node: RosNode;
  pkg: Package | null;
  endpoints: Endpoint[];
  showPrefix: boolean;
  resolvedNames: boolean;
  mismatchedEndpointIds: Set<string>;
  unconnectedEndpointIds: Set<string>;
  onAddEndpoint: (nodeId: string, role: EndpointRole) => void;
  onSelectEndpoint: (endpointId: string) => void;
}

function Row({
  endpoint,
  data,
}: {
  endpoint: Endpoint;
  data: NodeCardData;
}) {
  const resolved = resolveEndpointName(endpoint, data.node, data.pkg);
  const label = data.resolvedNames ? resolved : endpoint.name;
  const mismatch = data.mismatchedEndpointIds.has(endpoint.id);
  const unconnected = data.unconnectedEndpointIds.has(endpoint.id);
  const isSource =
    endpoint.role === "publisher" ||
    endpoint.role === "serviceClient" ||
    endpoint.role === "actionClient";

  return (
    <div
      className={`endpoint-row mono ${mismatch ? "is-mismatch" : ""}`}
      onClick={() => data.onSelectEndpoint(endpoint.id)}
      title={mismatch ? "Type does not match the other end" : endpoint.interface}
    >
      <Handle
        type={isSource ? "source" : "target"}
        position={isSource ? Position.Right : Position.Left}
        id={endpoint.id}
        style={{
          background: roleColor(endpoint.role),
          width: 7,
          height: 7,
          border: "none",
          [isSource ? "right" : "left"]: -4,
        }}
      />
      <span className="truncate" style={{ color: "var(--text)" }} title={label}>
        {label}
      </span>
      <span style={{ color: "var(--text-muted)" }}>:</span>
      <span
        className="truncate"
        style={{ color: "var(--text-muted)", minWidth: 0 }}
        title={endpoint.interface}
      >
        {shortType(endpoint.interface, data.showPrefix)}
        {endpoint.note ? ` (${endpoint.note})` : ""}
      </span>
      {unconnected && (
        <span
          aria-label="No matching endpoint"
          title="No matching endpoint"
          style={{
            width: 6,
            height: 6,
            borderRadius: 999,
            background: "var(--warning)",
            marginLeft: "auto",
          }}
        />
      )}
    </div>
  );
}

/** Cards resize in width only: their height follows the endpoint list. */
const CARD_MIN = 260;
const CARD_MAX = 520;
const CARD_PADDING = 36;

let scratch: CanvasRenderingContext2D | null = null;
function textWidth(text: string, font: string): number {
  if (!scratch) scratch = document.createElement("canvas").getContext("2d");
  if (!scratch) return text.length * 7;
  scratch.font = font;
  return scratch.measureText(text).width;
}

function NodeCardNodeImpl({ data, selected }: NodeProps) {
  const cardData = data as NodeCardData;
  const { node, pkg, endpoints } = cardData;
  const [previewWidth, setPreviewWidth] = useState<number | null>(null);

  /**
   * Automatic sizing: the card is never narrower than its longest row, so an
   * automatic width can never clip. A manual resize wider than that still wins.
   */
  const fitWidth = useMemo(() => {
    const rows = endpoints.map(
      (e) =>
        `${cardData.resolvedNames ? resolveEndpointName(e, node, pkg) : e.name} : ${shortType(
          e.interface,
          cardData.showPrefix,
        )}`,
    );
    const header = Math.max(
      textWidth(node.executable, "500 15px Rubik, system-ui, sans-serif"),
      textWidth(`${pkg?.namespace ?? ""}/${node.nodeName}`, "500 13px Rubik, system-ui, sans-serif"),
    );
    const widest = rows.reduce(
      (max, row) => Math.max(max, textWidth(row, "500 13px 'Ubuntu Mono', monospace")),
      header,
    );
    return Math.min(CARD_MAX, Math.max(CARD_MIN, Math.ceil(widest + CARD_PADDING)));
  }, [endpoints, node.executable, node.nodeName, pkg, cardData.showPrefix, cardData.resolvedNames]);

  const width = Math.min(
    CARD_MAX,
    Math.max(CARD_MIN, previewWidth ?? Math.max(node.visual.width, fitWidth)),
  );
  const namespace =
    node.namespaceOverride != null ? node.namespaceOverride : (pkg?.namespace ?? "");

  return (
    <div
      className={`node-card ${selected ? "is-selected" : ""}`}
      style={{ width, minWidth: CARD_MIN, maxWidth: CARD_MAX }}
    >
      <TransformOverlay
        elementId={node.id}
        selected={!!selected}
        minWidth={CARD_MIN}
        maxWidth={CARD_MAX}
        minHeight={40}
        horizontalOnly
        onPreview={(preview) => setPreviewWidth(preview?.size?.width ?? null)}
        onResizeEnd={(size) => {
          setPreviewWidth(null);
          useDocumentStore.getState().updateNode(node.id, {
            visual: { ...node.visual, width: size.width },
          });
        }}
      />
      <div className="px-3 py-2">
        <div
          className="brand"
          style={{ color: "var(--text)", fontSize: 15, fontWeight: 500 }}
        >
          {node.executable}
        </div>
        {!node.visual.collapsed && (
          <div
            className="brand flex"
            style={{ color: "var(--text-muted)", fontSize: 13, fontWeight: 500 }}
          >
            <span>{namespace}/</span>
            <InlineEdit
              elementId={node.id}
              value={node.nodeName}
              onCommit={(nodeName) =>
                useDocumentStore.getState().updateNode(node.id, { nodeName })
              }
            />
          </div>
        )}
      </div>

      {!node.visual.collapsed &&
        ROLE_ORDER.map((role) => {
          const rows = endpoints.filter((e) => e.role === role);
          const mode = node.visual.sectionVisibility[role] ?? "auto";
          if (mode === "never") return null;
          if (mode === "auto" && rows.length === 0) return null;
          return (
            <div key={role} className="card-section">
              <div className="group flex items-center gap-1.5 mb-1">
                <span
                  style={{
                    width: 6,
                    height: 6,
                    borderRadius: 999,
                    background: roleColor(role),
                  }}
                />
                <span className="section-heading" style={{ color: roleColor(role) }}>
                  {strings.roles[role]}
                </span>
                <button
                  className="nodrag ml-auto opacity-0 group-hover:opacity-100 focus:opacity-100 text-[13px] leading-none"
                  data-export-ignore
                  style={{ color: roleColor(role) }}
                  aria-label={`Add ${strings.roles[role]}`}
                  onClick={(event) => {
                    event.stopPropagation();
                    cardData.onAddEndpoint(node.id, role);
                  }}
                >
                  +
                </button>
              </div>
              {rows.length === 0 ? (
                // "always" on an empty section: the TikZ dash.
                <div className="endpoint-row mono" style={{ color: "var(--text-muted)" }}>
                  -
                </div>
              ) : (
                rows.map((endpoint) => (
                  <Row key={endpoint.id} endpoint={endpoint} data={cardData} />
                ))
              )}
            </div>
          );
        })}

      {!node.visual.collapsed &&
        (node.visual.sectionVisibility.parameters ?? "auto") !== "never" &&
        node.parameters.length > 0 && (
          <div className="card-section">
            <div className="section-heading mb-1" style={{ color: "var(--text-muted)" }}>
              {strings.roles.parameters}
            </div>
            {node.parameters.map((parameter) => (
              <div
                key={parameter.id}
                className="endpoint-row mono"
                style={{ color: "var(--text-muted)" }}
              >
                {parameter.name} : {parameter.type}
              </div>
            ))}
          </div>
        )}

      {/* Same four-sided set the shapes use, so an arrow attaches to a card too. */}
      <Handles />
    </div>
  );
}

export const NodeCardNode = memo(NodeCardNodeImpl);
