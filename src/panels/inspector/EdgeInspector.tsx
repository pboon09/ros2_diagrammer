import { type ComponentType } from "react";
import { strings } from "../../i18n/strings.js";
import { type ArrowStyle, type EdgeVisual } from "../../model/types.js";
import { useDocumentStore } from "../../store/documentStore.js";
import { AppearanceSection, ARROW_OPTIONS, IconGroup } from "./Appearance.tsx";
import { Trash } from "../../components/icons.tsx";
import { PropRow, Section } from "../../components/primitives.tsx";
import { Field } from "./fields.tsx";

const flipped = (Icon: ComponentType<{ size?: number }>) =>
  function FlippedIcon({ size = 16 }: { size?: number }) {
    return (
      <span style={{ display: "inline-flex", transform: "scaleX(-1)" }}>
        <Icon size={size} />
      </span>
    );
  };

export function EdgeInspector({ edgeKey }: { edgeKey: string }) {
  const connection = useDocumentStore((s) => s.doc.connections.find((c) => c.id === edgeKey));
  const updateConnection = useDocumentStore((s) => s.updateConnection);
  const deleteConnections = useDocumentStore((s) => s.deleteConnections);

  if (!connection) return <p className="prop-empty">{strings.panels.noSelection}</p>;

  if (connection.auto) {
    return (
      <Section title="Automatic arrow">
        <p className="prop-hint">{strings.panels.autoEdgeNote}</p>
        <button className="btn btn-sm" onClick={() => deleteConnections([connection.id])}>
          {strings.panels.autoEdgeReset}
        </button>
      </Section>
    );
  }

  const visual = connection.visual;
  const patch = (next: EdgeVisual) => {
    const live = useDocumentStore.getState().doc.connections.find((c) => c.id === edgeKey);
    if (live) updateConnection(edgeKey, { visual: { ...live.visual, ...next } });
  };
  const arrowValue = (which: "start" | "end"): ArrowStyle =>
    (which === "end" ? visual.arrowEndStyle : visual.arrowStartStyle) ??
    ((which === "end" ? visual.arrowEnd : visual.arrowStart) ? "filled" : "none");

  return (
    <>
      <Section title="Arrow">
        <Field label={strings.panels.label} value={connection.label ?? ""} onCommit={(label) => updateConnection(edgeKey, { label })} />
        <PropRow label={strings.panels.arrowheads}>
          <IconGroup<ArrowStyle>
            label={strings.panels.arrowStart}
            value={arrowValue("start")}
            onChange={(arrowStartStyle) => patch({ arrowStartStyle })}
            options={ARROW_OPTIONS.map((option) => ({ ...option, icon: flipped(option.icon) }))}
          />
          <IconGroup<ArrowStyle>
            label={strings.panels.arrowEnd}
            value={arrowValue("end")}
            onChange={(arrowEndStyle) => patch({ arrowEndStyle })}
            options={ARROW_OPTIONS}
          />
        </PropRow>
      </Section>
      <Section title={strings.panels.appearance}>
        <AppearanceSection
          color={visual.color ?? "token:text-muted"}
          onColor={(color) => patch({ color })}
          strokeWidth={visual.strokeWidth ?? 1.5}
          onStrokeWidth={(strokeWidth) => patch({ strokeWidth })}
          lineStyle={visual.lineStyle ?? (visual.dashed ? "dashed" : "solid")}
          onLineStyle={(lineStyle) => patch({ lineStyle })}
        />
      </Section>
      <div className="prop-actions">
        <button className="btn btn-danger" onClick={() => deleteConnections([edgeKey])}>
          <Trash size={16} />
          Delete arrow
        </button>
      </div>
    </>
  );
}
