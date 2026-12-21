import { type ReactNode } from "react";
import { strings } from "../../i18n/strings.js";
import {
  AlignBottomEdges,
  AlignHCenters,
  AlignLeftEdges,
  AlignRightEdges,
  AlignTopEdges,
  AlignVCenters,
  DistributeH,
  DistributeV,
  Group,
  Ungroup,
} from "../../components/icons.tsx";
import { useUiStore } from "../../store/uiStore.js";
import { alignElements, distributeElements } from "../../editor/arrange.js";
import { PropRow, Section } from "../../components/primitives.tsx";
import { Actions } from "./fields.tsx";

export function MultiProperties({ ids }: { ids: string[] }) {
  const groupElements = useUiStore((s) => s.groupElements);
  const ungroupElements = useUiStore((s) => s.ungroupElements);
  const button = (label: string, icon: ReactNode, onClick: () => void, disabled = false) => (
    <button type="button" aria-label={label} title={label} disabled={disabled} onClick={onClick}>
      {icon}
    </button>
  );
  return (
    <>
      <Section title="Arrange">
        <PropRow label="Align">
          <span className="icon-group">
            {button(strings.editor.alignLeft, <AlignLeftEdges size={16} />, () => alignElements(ids, "left"))}
            {button(strings.editor.alignCentre, <AlignHCenters size={16} />, () => alignElements(ids, "center"))}
            {button(strings.editor.alignRight, <AlignRightEdges size={16} />, () => alignElements(ids, "right"))}
          </span>
          <span className="icon-group">
            {button(strings.editor.alignTop, <AlignTopEdges size={16} />, () => alignElements(ids, "top"))}
            {button(strings.editor.alignMiddle, <AlignVCenters size={16} />, () => alignElements(ids, "middle"))}
            {button(strings.editor.alignBottom, <AlignBottomEdges size={16} />, () => alignElements(ids, "bottom"))}
          </span>
        </PropRow>
        <PropRow label="Distribute">
          <span className="icon-group">
            {button(strings.editor.distributeH, <DistributeH size={16} />, () => distributeElements(ids, "horizontal"), ids.length < 3)}
            {button(strings.editor.distributeV, <DistributeV size={16} />, () => distributeElements(ids, "vertical"), ids.length < 3)}
          </span>
        </PropRow>
        <PropRow label="Group">
          <button className="btn btn-sm" onClick={() => groupElements(ids)}>
            <Group size={16} />
            {strings.editor.group}
          </button>
          <button className="btn btn-sm" onClick={() => ungroupElements(ids)}>
            <Ungroup size={16} />
            {strings.editor.ungroup}
          </button>
        </PropRow>
      </Section>
      <Actions ids={ids} deleteLabel={`Delete ${ids.length}`} />
    </>
  );
}
