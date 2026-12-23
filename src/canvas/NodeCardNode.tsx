import { memo, useLayoutEffect, useMemo, useRef, useState } from "react";
import { nameError } from "../validate/validate.js";
import { useUiStore } from "../store/uiStore.js";
import { useDocumentStore } from "../store/documentStore.js";
import { InlineEdit } from "./InlineEdit.tsx";
import { Handles } from "./OtherNodes.tsx";
import { TransformOverlay } from "./TransformOverlay.tsx";
import type { NodeProps } from "@xyflow/react";
import { strings } from "../i18n/strings.js";
import { finalEndpointName } from "../model/resolve.js";
import { isDefaultQos, qosDescription } from "../model/qos.js";
import type { Endpoint, EndpointRole, Package, RosNode } from "../model/types.js";
import { ROLE_ORDER, roleColor, shortType } from "./roles.js";
import { cssColor } from "../components/ColorPicker.tsx";
import { Add } from "../components/icons.tsx";
import { InlineAddRow } from "./InlineAddRow.tsx";
import { measureRows, useRowOffsets } from "./rowOffsets.js";

export interface NodeCardData extends Record<string, unknown> {
  node: RosNode;
  pkg: Package | null;
  endpoints: Endpoint[];
  showPrefix: boolean;
  related: boolean;
  highlightedEndpointIds: Set<string>;
  conflictedEndpointIds: Set<string>;
  resolvedNames: boolean;
  onAddEndpoint: (nodeId: string, role: EndpointRole) => void;
  onSelectEndpoint: (endpointId: string) => void;
  adding: EndpointRole | null;
}

function Row({
  endpoint,
  data,
}: {
  endpoint: Endpoint;
  data: NodeCardData;
}) {
  const resolved = finalEndpointName(endpoint, data.node, data.pkg);
  const label = data.resolvedNames ? resolved : endpoint.name;
  const customQos = !isDefaultQos(endpoint.qos);
  const conflictTitle = useUiStore.getState().conflictReasons[endpoint.id] ?? endpoint.interface;
  return (
    <div
      data-endpoint-id={endpoint.id}
      className={`endpoint-row${
        data.highlightedEndpointIds.has(endpoint.id) ? " is-related" : ""
      }${data.conflictedEndpointIds.has(endpoint.id) ? " is-conflict" : ""}`}
      onClick={(event) => {
        if (!(event.ctrlKey || event.metaKey || event.shiftKey)) data.onSelectEndpoint(endpoint.id);
      }}
      title={data.conflictedEndpointIds.has(endpoint.id) ? conflictTitle : endpoint.interface}
    >
      <span className="ep-name" title={label}>
        {label}
      </span>
      <span className="ep-type" title={customQos ? `${endpoint.interface}\nQoS: ${qosDescription(endpoint.qos)}` : endpoint.interface}>
        {shortType(endpoint.interface, data.showPrefix)}
        {customQos ? <span className="ep-qos-dot" aria-label="Custom QoS" /> : null}
      </span>
    </div>
  );
}

const CARD_MIN = 248;
const CARD_MAX = 600;
const CARD_PADDING = 44;
const KIND_BADGE_WIDTH = 88;
const HEADER_EXTRA_WIDTH = 44;
const ROW_NAME_TYPE_GAP = 24;
const ROW_TRAILING_WIDTH = 10;
// Must match the node card fonts in styles/canvas.css.
const EXEC_FONT = "600 15px";
const NAME_FONT = "400 13px";
const ENDPOINT_NAME_FONT = "400 14px";
const ENDPOINT_TYPE_FONT = "400 12.5px";

let fontCache: { sans: string; mono: string } | null = null;
function fonts() {
  if (!fontCache) {
    const style = getComputedStyle(document.documentElement);
    fontCache = {
      sans: style.getPropertyValue("--font-sans").trim() || "system-ui, sans-serif",
      mono: style.getPropertyValue("--font-mono").trim() || "monospace",
    };
  }
  return fontCache;
}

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
  const cardRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (cardRef.current) useRowOffsets.getState().report(node.id, measureRows(cardRef.current));
  });
  useLayoutEffect(() => {
    const card = cardRef.current;
    if (!card) return;
    const observer = new ResizeObserver(() => useRowOffsets.getState().report(node.id, measureRows(card)));
    observer.observe(card);
    return () => observer.disconnect();
  }, [node.id]);

  const fitWidth = useMemo(() => {
    const rows = endpoints.map(
      (e) =>
        `${cardData.resolvedNames ? finalEndpointName(e, node, pkg) : e.name} : ${shortType(
          e.interface,
          cardData.showPrefix,
        )}`,
    );
    const { sans, mono } = fonts();
    const badges = (node.kind && node.kind !== "regular" ? KIND_BADGE_WIDTH : 0) + HEADER_EXTRA_WIDTH;
    const header = Math.max(
      textWidth(node.executable, `${EXEC_FONT} ${sans}`) + badges,
      textWidth(`${pkg?.namespace ?? ""}/${node.nodeName}`, `${NAME_FONT} ${sans}`),
    );
    const widest = endpoints.reduce((max, e, i) => {
      const label = cardData.resolvedNames ? finalEndpointName(e, node, pkg) : e.name;
      const type = rows[i]!.slice(rows[i]!.lastIndexOf(" : ") + 3);
      return Math.max(max, textWidth(label, `${ENDPOINT_NAME_FONT} ${sans}`) + ROW_NAME_TYPE_GAP + textWidth(type, `${ENDPOINT_TYPE_FONT} ${mono}`) + ROW_TRAILING_WIDTH);
    }, header);
    return Math.min(CARD_MAX, Math.max(CARD_MIN, Math.ceil(widest + CARD_PADDING)));
  }, [endpoints, node, pkg, cardData.showPrefix, cardData.resolvedNames]);

  const width = Math.min(
    CARD_MAX,
    Math.max(CARD_MIN, previewWidth ?? Math.max(node.visual.width, fitWidth)),
  );
  const namespace =
    node.namespaceOverride != null ? node.namespaceOverride : (pkg?.namespace ?? "");

  return (
    <div
      ref={cardRef}
      className={`node-card ${selected ? "is-selected" : ""}${data.related ? " is-related" : ""}`}
      style={{
        width,
        minWidth: CARD_MIN,
        maxWidth: CARD_MAX,
        ...(node.visual.accentColor ? { ["--card-accent" as string]: cssColor(node.visual.accentColor) } : {}),
      }}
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
      <div className="node-card-head">
        <div className="node-card-title">
          <span className="node-card-exec" title={node.executable}>
            {node.executable}
          </span>
          {node.kind === "lifecycle" && (
            <span className="node-kind" title="Lifecycle (managed) node">
              lifecycle
            </span>
          )}
          {node.kind === "component" && (
            <span className="node-kind" title="Composable node (component)">
              component
            </span>
          )}
          <button
            type="button"
            className={`node-lang nodrag is-${node.language}`}
            title={`${node.language === "cpp" ? "C++" : "Python"} node · click to switch to ${
              node.language === "cpp" ? "Python" : "C++"
            }`}
            onPointerDown={(event) => event.stopPropagation()}
            onClick={(event) => {
              event.stopPropagation();
              useDocumentStore
                .getState()
                .updateNode(node.id, { language: node.language === "cpp" ? "python" : "cpp" });
            }}
          >
            {node.language === "cpp" ? "C++" : "Py"}
          </button>
        </div>
        {!node.visual.collapsed && (node.nodeName !== node.executable.replace(/\.py$/, "") || namespace) && (
          <div className="node-card-name">
            <span>{namespace}/</span>
            <InlineEdit
              elementId={node.id}
              value={node.nodeName}
              validate={(v) => nameError("token", v)}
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
          const adding = cardData.adding === role;
          if (mode === "never" && !adding) return null;
          if (mode === "auto" && rows.length === 0 && !adding) return null;
          return (
            <div key={role} className="card-section" data-role={role}>
              <div className="card-section-head">
                <span className="role-dot" style={{ background: roleColor(role) }} />
                <span className="section-heading" style={{ color: roleColor(role) }}>
                  {strings.roles[role]}
                </span>
                <button
                  className="nodrag section-add"
                  data-export-ignore
                  style={{ color: roleColor(role) }}
                  aria-label={`Add ${strings.roles[role]}`}
                  onClick={(event) => {
                    event.stopPropagation();
                    cardData.onAddEndpoint(node.id, role);
                  }}
                >
                  <Add size={14} />
                </button>
              </div>
              {rows.length === 0 && !adding ? (
                <div className="endpoint-row is-empty">none</div>
              ) : (
                rows.map((endpoint) => (
                  <Row key={endpoint.id} endpoint={endpoint} data={cardData} />
                ))
              )}
              {adding && <InlineAddRow nodeId={node.id} role={role} />}
            </div>
          );
        })}

      {!node.visual.collapsed &&
        node.visual.sectionVisibility.parameters === "always" &&
        node.parameters.length > 0 && (
          <div className="card-section" data-role="parameters">
            <div className="card-section-head">
              <span className="section-heading" style={{ color: "var(--text-muted)" }}>
                {strings.roles.parameters}
              </span>
            </div>
            {node.parameters.map((parameter) => (
              <div
                key={parameter.id}
                className="endpoint-row"
                style={{ cursor: "default" }}
                title={parameter.description || undefined}
              >
                <span className="ep-name">{parameter.name}</span>
                <span className="ep-type">{parameter.type}</span>
              </div>
            ))}
          </div>
        )}

      <Handles />
    </div>
  );
}

export const NodeCardNode = memo(NodeCardNodeImpl);
