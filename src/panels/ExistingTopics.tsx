import { useMemo } from "react";
import { strings } from "../i18n/strings.js";
import { resolveEndpointName } from "../model/resolve.js";
import type { DiagramDocument, Endpoint, EndpointRole } from "../model/types.js";
import { COMPATIBLE_ROLES } from "../flow/roles.js";

export interface TopicSuggestion {
  name: string;
  scope: Endpoint["nameScope"];
  interfaceType: string;
  publisher: string;
}

/**
 * What the other side of this role already offers: a subscriber sees published
 * topics, a publisher sees subscribed ones, a client sees existing servers.
 */
export function useTopicSuggestions(
  doc: DiagramDocument,
): Partial<Record<EndpointRole, TopicSuggestion[]>> {
  return useMemo(() => {
    const byRole: Partial<Record<EndpointRole, TopicSuggestion[]>> = {};
    for (const role of Object.keys(COMPATIBLE_ROLES) as EndpointRole[]) {
      byRole[role] = collect(doc, role);
    }
    return byRole;
  }, [doc]);
}

function collect(doc: DiagramDocument, role: EndpointRole): TopicSuggestion[] {
  {
    const counterpart = COMPATIBLE_ROLES[role];
    const seen = new Set<string>();
    const out: TopicSuggestion[] = [];
    for (const endpoint of doc.endpoints) {
      if (endpoint.role !== counterpart) continue;
      const node = doc.nodes.find((n) => n.id === endpoint.nodeId);
      if (!node) continue;
      const pkg = node.packageId
        ? (doc.packages.find((p) => p.id === node.packageId) ?? null)
        : null;
      const resolved = resolveEndpointName(endpoint, node, pkg);
      const key = `${resolved}|${endpoint.interface}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({
        // Absolute, so the pair resolves to one name and connects at once.
        name: resolved,
        scope: "absolute",
        interfaceType: endpoint.interface,
        publisher: node.nodeName,
      });
    }
    return out;
  }
}

export function ExistingTopics({
  suggestions,
  onPick,
}: {
  suggestions: TopicSuggestion[];
  onPick: (suggestion: TopicSuggestion) => void;
}) {
  if (suggestions.length === 0) return null;
  return (
    <div className="insp-field">
      <span className="panel-heading">{strings.panels.existingTopics}</span>
      <div className="existing-topics">
        {suggestions.map((suggestion) => (
          <button
            key={`${suggestion.name}|${suggestion.interfaceType}`}
            data-existing-topic
            className="menu-item mono"
            title={`${suggestion.name} — ${suggestion.interfaceType} from ${suggestion.publisher}`}
            onClick={() => onPick(suggestion)}
          >
            <span className="insp-value">{suggestion.name}</span>
            <span
              className="insp-value"
              style={{ marginLeft: "auto", color: "var(--text-muted)", fontSize: 12 }}
            >
              {suggestion.publisher}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
