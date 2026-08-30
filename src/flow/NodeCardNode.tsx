import { memo } from "react";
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
      className={`endpoint-row mono flex items-center gap-1 ${mismatch ? "is-mismatch" : ""}`}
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
      <span style={{ color: "var(--text)" }}>{label}</span>
      <span style={{ color: "var(--text-muted)" }}>
        : {shortType(endpoint.interface, data.showPrefix)}
      </span>
      {endpoint.note && (
        <span style={{ color: "var(--text-muted)" }}>({endpoint.note})</span>
      )}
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

function NodeCardNodeImpl({ data, selected }: NodeProps) {
  const cardData = data as NodeCardData;
  const { node, pkg, endpoints } = cardData;
  const namespace =
    node.namespaceOverride != null ? node.namespaceOverride : (pkg?.namespace ?? "");

  return (
    <div
      className={`node-card ${selected ? "is-selected" : ""}`}
      style={{ width: node.visual.width }}
    >
      <div className="px-3 py-2">
        <div className="mono text-[13px] font-bold" style={{ color: "var(--text)" }}>
          {node.executable}
        </div>
        {!node.visual.collapsed && (
          <div className="mono text-[11px]" style={{ color: "var(--text-muted)" }}>
            {namespace}/{node.nodeName}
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
              <div className="flex items-center gap-1.5 mb-1">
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
                  className="nodrag ml-auto opacity-0 hover:opacity-100 focus:opacity-100 text-[13px] leading-none"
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

      <Handle type="target" position={Position.Left} id="node-in" style={{ opacity: 0 }} />
      <Handle type="source" position={Position.Right} id="node-out" style={{ opacity: 0 }} />
    </div>
  );
}

export const NodeCardNode = memo(NodeCardNodeImpl);
