import { useShallow } from "zustand/react/shallow";
import { strings } from "../../i18n/strings.js";
import { useDocumentStore } from "../../store/documentStore.js";
import { useUiStore } from "../../store/uiStore.js";
import { PropRow, Section, Segmented } from "../../components/primitives.tsx";
import { RULE_CODES } from "../../validate/validate.js";
import { Field } from "./fields.tsx";

const DISTROS = [
  { value: "humble", label: "Humble Hawksbill (LTS)" },
  { value: "jazzy", label: "Jazzy Jalisco (LTS)" },
  { value: "kilted", label: "Kilted Kaiju" },
  { value: "rolling", label: "Rolling Ridley" },
  { value: "iron", label: "Iron Irwini (EOL)" },
  { value: "foxy", label: "Foxy Fitzroy (EOL)" },
];

export function DocumentProperties() {
  const meta = useDocumentStore((s) => s.doc.document);
  const settings = useDocumentStore((s) => s.doc.settings);
  const counts = useDocumentStore(
    useShallow((s) => ({
    nodes: s.doc.nodes.length,
    endpoints: s.doc.endpoints.length,
    packages: s.doc.packages.length,
    })),
  );
  const setMeta = useDocumentStore((s) => s.setDocumentMeta);
  const update = useDocumentStore((s) => s.updateSettings);
  const autoEdges = useUiStore((s) => s.autoEdgesEnabled);
  const hasLayout = useDocumentStore((s) => {
    const layout = s.doc.lineLayout;
    return !!layout && (Object.keys(layout.sides).length > 0 || Object.keys(layout.routes).length > 0);
  });
  const toggleAutoEdges = useUiStore((s) => s.toggleAutoEdges);
  const highlight = useUiStore((s) => s.highlightEnabled);
  const toggleHighlight = useUiStore((s) => s.toggleHighlight);
  const knownDistro = DISTROS.some((d) => d.value === meta.rosDistro);

  return (
    <>
      <Section title="Diagram">
        <Field label="Name" value={meta.name} onCommit={(name) => setMeta({ name })} />
        <PropRow label="ROS 2 distro" title="Used for generated code, the README and distro-specific checks.">
          <select
            className="field"
            aria-label="ROS 2 distro"
            value={meta.rosDistro}
            onChange={(event) => setMeta({ rosDistro: event.target.value })}
          >
            {!knownDistro && <option value={meta.rosDistro}>{meta.rosDistro || "unset"}</option>}
            {DISTROS.map((d) => (
              <option key={d.value} value={d.value}>
                {d.label}
              </option>
            ))}
          </select>
        </PropRow>
        <PropRow label="Contents">
          <span className="muted">
            {counts.nodes} nodes · {counts.endpoints} interfaces · {counts.packages} packages
          </span>
        </PropRow>
      </Section>

      <Section title="Names">
        <PropRow label="Topic names" title="Resolved shows the full name after namespaces and remappings.">
          <Segmented
            label="Topic names"
            value={settings.topicNameDisplay}
            onChange={(topicNameDisplay) => update({ topicNameDisplay })}
            options={[
              { value: "relative", label: "As written" },
              { value: "resolved", label: "Resolved" },
            ]}
          />
        </PropRow>
        <PropRow label="Type prefix">
          <label className="check">
            <input
              type="checkbox"
              checked={settings.showInterfacePackagePrefix}
              onChange={(event) => update({ showInterfacePackagePrefix: event.target.checked })}
            />
            <span>Show package, e.g. sensor_msgs/Image</span>
          </label>
        </PropRow>
      </Section>

      <Section title="Connections">
        <PropRow label="Lines">
          <label className="check">
            <input type="checkbox" checked={autoEdges} onChange={toggleAutoEdges} />
            <span>Connect rows that share a name</span>
          </label>
        </PropRow>
        <PropRow
          label="Arrowheads"
          title="Flow: publisher to subscriber, client to server. Both: services and actions also point back at the client, for the reply."
        >
          <Segmented
            label="Arrowheads"
            value={settings.lineArrows ?? "flow"}
            onChange={(lineArrows) => update({ lineArrows })}
            options={[
              { value: "flow", label: "Flow" },
              { value: "both", label: "Both" },
              { value: "none", label: "None" },
            ]}
          />
        </PropRow>
        <PropRow label="Match types">
          <label className="check" title="Off: a publisher and subscriber on one name connect even if their types differ (shown as a mismatch).">
            <input
              type="checkbox"
              checked={settings.autoConnectRequiresTypeMatch}
              onChange={(event) => update({ autoConnectRequiresTypeMatch: event.target.checked })}
            />
            <span>Only connect identical types</span>
          </label>
        </PropRow>
        <PropRow label="Highlight">
          <label className="check">
            <input type="checkbox" checked={highlight} onChange={toggleHighlight} />
            <span>Light up a topic on click</span>
          </label>
        </PropRow>
        <PropRow label="Line layout" title="Click a line, drag its handle to move it, or use ⇄ to switch which side of the card it attaches to. Double-click a line to reset it.">
          <button
            type="button"
            className="btn btn-sm"
            disabled={!hasLayout}
            onClick={() => useDocumentStore.getState().updateLineLayout(() => ({ sides: {}, routes: {} }))}
          >
            Reset all lines
          </button>
        </PropRow>
      </Section>

      <Section title="Canvas" defaultOpen={false}>
        <PropRow label="Snap to grid">
          <label className="check">
            <input type="checkbox" checked={settings.snapToGrid} onChange={(event) => update({ snapToGrid: event.target.checked })} />
            <span>Snap while dragging</span>
          </label>
        </PropRow>
        <PropRow label="Grid size">
          <input
            className="field"
            type="number"
            min={4}
            max={64}
            step={4}
            aria-label="Grid size"
            value={settings.gridSize}
            onChange={(event) => update({ gridSize: Math.max(4, Number(event.target.value) || 16) })}
          />
        </PropRow>
      </Section>

      <Section title="Checks" defaultOpen={false}>
        <p className="prop-hint">Which problems the Problems panel reports.</p>
        {RULE_CODES.map((code) => (
          <label key={code} className="check" style={{ display: "flex", padding: "3px 0" }}>
            <input
              type="checkbox"
              checked={settings.validationsEnabled[code] !== false}
              onChange={(event) =>
                update({ validationsEnabled: { ...settings.validationsEnabled, [code]: event.target.checked } })
              }
            />
            <span>{strings.rules[code as keyof typeof strings.rules] ?? code}</span>
            <span className="kbd ml-auto">{code}</span>
          </label>
        ))}
      </Section>

      <Section title="Description" defaultOpen={false}>
        <textarea
          className="field"
          aria-label="Description"
          placeholder="What this system does, for the README and Markdown export."
          value={meta.description}
          onChange={(event) => setMeta({ description: event.target.value })}
        />
      </Section>
    </>
  );
}
