import { strings } from "../../i18n/strings.js";
import { type Annotation } from "../../model/types.js";
import { useDocumentStore } from "../../store/documentStore.js";
import { putAsset } from "../../store/db.js";
import { ColorPicker } from "../../components/ColorPicker.tsx";
import {
  AppearanceSection,
  HORIZONTAL_OPTIONS,
  IconGroup,
  TextStyleToolbar,
  VERTICAL_OPTIONS,
} from "./Appearance.tsx";
import { useUiStore } from "../../store/uiStore.js";
import { PropRow, Section } from "../../components/primitives.tsx";
import { Field, Actions } from "./fields.tsx";

export function AnnotationProperties({ id }: { id: string }) {
  const annotation = useDocumentStore((s) => s.doc.annotations.find((a) => a.id === id))!;
  const updateAnnotation = useDocumentStore((s) => s.updateAnnotation);
  const vertical = useUiStore((s) => s.verticalAlign[id]);
  const setVerticalAlign = useUiStore((s) => s.setVerticalAlign);
  const style = useUiStore((s) => s.shapeStyle[id]);
  const setShapeStyle = useUiStore((s) => s.setShapeStyle);

  const patchVisual = (patch: Partial<Annotation["visual"]>) => {
    const live = useDocumentStore.getState().doc.annotations.find((a) => a.id === id);
    if (live) updateAnnotation(id, { visual: { ...live.visual, ...patch } });
  };
  const title = annotation.kind === "text" ? "Text" : annotation.kind === "image" ? "Image" : "Frame";

  return (
    <>
      <Section title={title}>
        {annotation.kind !== "frame" && (
          <Field label={annotation.kind === "image" ? "Caption" : "Text"} value={annotation.text} onCommit={(text) => updateAnnotation(id, { text })} />
        )}
        {annotation.kind === "image" && (
          <PropRow label="Image">
            <input
              className="field"
              type="file"
              accept="image/*"
              aria-label="Replace image"
              style={{ paddingTop: 3 }}
              onChange={async (event) => {
                const chosen = event.target.files?.[0];
                if (!chosen) return;
                updateAnnotation(id, { imageAssetId: await putAsset(chosen, chosen.name) });
              }}
            />
          </PropRow>
        )}
        {annotation.kind !== "image" && (
          <PropRow label="Rotation">
            <input
              className="field"
              type="number"
              aria-label="Rotation in degrees"
              value={annotation.visual.rotation}
              onChange={(event) => patchVisual({ rotation: Number(event.target.value) })}
            />
            <span className="subtle">°</span>
          </PropRow>
        )}
      </Section>

      {annotation.kind === "text" && (
        <Section title={strings.panels.textStyle}>
          <PropRow label="Style">
            <TextStyleToolbar
              bold={annotation.visual.fontWeight >= 700}
              italic={annotation.visual.fontStyle === "italic"}
              underline={annotation.visual.textDecoration === "underline"}
              onToggleBold={() => patchVisual({ fontWeight: annotation.visual.fontWeight >= 700 ? 400 : 700 })}
              onToggleItalic={() => patchVisual({ fontStyle: annotation.visual.fontStyle === "italic" ? "normal" : "italic" })}
              onToggleUnderline={() =>
                patchVisual({ textDecoration: annotation.visual.textDecoration === "underline" ? "none" : "underline" })
              }
            />
          </PropRow>
          <PropRow label={strings.panels.align}>
            <IconGroup<"left" | "center" | "right">
              label={strings.editor.alignLeft}
              value={annotation.visual.align}
              onChange={(align) => patchVisual({ align })}
              options={HORIZONTAL_OPTIONS}
            />
            <IconGroup<"top" | "middle" | "bottom">
              label={strings.editor.alignTop}
              value={vertical ?? "middle"}
              onChange={(value) => setVerticalAlign(id, value)}
              options={VERTICAL_OPTIONS}
            />
          </PropRow>
          <PropRow label={strings.panels.fontSize}>
            <input
              className="field"
              type="number"
              min={8}
              max={96}
              aria-label="Font size"
              value={annotation.visual.fontSize}
              onChange={(event) => patchVisual({ fontSize: Number(event.target.value) })}
            />
          </PropRow>
          <PropRow label="Colour">
            <ColorPicker value={annotation.visual.color} label="Text colour" onChange={(color) => patchVisual({ color })} />
          </PropRow>
        </Section>
      )}

      {annotation.kind === "frame" && (
        <Section title={strings.panels.appearance}>
          <AppearanceSection
            color={annotation.visual.borderColor}
            onColor={(borderColor) => patchVisual({ borderColor })}
            strokeWidth={style?.strokeWidth ?? 1}
            onStrokeWidth={(strokeWidth) => setShapeStyle(id, { strokeWidth })}
            lineStyle={style?.lineStyle ?? (annotation.visual.borderStyle === "dashed" ? "dashed" : "solid")}
            onLineStyle={(lineStyle) => {
              setShapeStyle(id, { lineStyle });
              patchVisual({ borderStyle: lineStyle === "dashed" ? "dashed" : "solid" });
            }}
          />
        </Section>
      )}
      <Actions ids={[id]} deleteLabel="Delete" />
    </>
  );
}
