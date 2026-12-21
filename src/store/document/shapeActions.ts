import type { Annotation, Device, DiagramFile } from "../../model/types.js";
import { cascade, makeId } from "../emptyDocument.js";
import { touch } from "./helpers.js";
import { choosePackage } from "./packageMembership.js";
import type { DocumentActions, GetState, SetState } from "./types.js";

export const shapeActions = (
  set: SetState,
  get: GetState,
): Pick<
  DocumentActions,
  "addDevice" | "addFile" | "addAnnotation" | "updateDevice" | "updateFile" | "updateAnnotation"
> => ({
  addDevice: (partial, position) => {
    const id = makeId("dev");
    const device: Device = {
      id,
      name: "New device",
      category: "other",
      description: "",
      imageAssetId: null,
      visual: {
        position: cascade(get().doc.devices.length, { x: 100, y: 700 }),
        size: { width: 220, height: 56 },
        showLabel: true,
        labelPosition: "below",
        frameStyle: "solid",
      },
      ...partial,
    };
    if (position) device.visual = { ...device.visual, position };
    set((s) => ({ doc: touch({ ...s.doc, devices: [...s.doc.devices, device] }) }));
    return id;
  },

  addFile: (partial, position) => {
    const id = makeId("file");
    const file: DiagramFile = {
      id,
      name: "config.yaml",
      fileType: "yaml",
      description: "",
      visual: {
        position: cascade(get().doc.files.length, { x: 100, y: 900 }),
        size: { width: 220, height: 56 },
        color: "token:text-muted",
        borderStyle: "dashed",
      },
      ...partial,
    };
    if (position) file.visual = { ...file.visual, position };
    if (partial?.packageId === undefined) file.packageId = choosePackage(get().doc, get().selection, file.visual.position);
    set((s) => ({ doc: touch({ ...s.doc, files: [...s.doc.files, file] }) }));
    return id;
  },

  addAnnotation: (partial, position) => {
    const id = makeId("ann");
    const annotation: Annotation = {
      id,
      kind: "text",
      text: "Label",
      imageAssetId: null,
      visual: {
        position: cascade(get().doc.annotations.length, { x: 100, y: 20 }),
        size: { width: 220, height: 32 },
        fontSize: 14,
        fontWeight: 600,
        color: "#58606C",
        align: "left",
        fill: "transparent",
        borderColor: "#AAB2BE",
        borderStyle: "none",
        borderRadius: 6,
        rotation: 0,
        zIndex: 0,
      },
      ...partial,
    };
    if (position) annotation.visual = { ...annotation.visual, position };
    set((s) => ({
      doc: touch({ ...s.doc, annotations: [...s.doc.annotations, annotation] }),
    }));
    return id;
  },

  updateDevice: (id, patch) =>
    set((s) => ({
      doc: touch({
        ...s.doc,
        devices: s.doc.devices.map((d) => (d.id === id ? { ...d, ...patch } : d)),
      }),
    })),
  updateFile: (id, patch) =>
    set((s) => ({
      doc: touch({
        ...s.doc,
        files: s.doc.files.map((f) => (f.id === id ? { ...f, ...patch } : f)),
      }),
    })),
  updateAnnotation: (id, patch) =>
    set((s) => ({
      doc: touch({
        ...s.doc,
        annotations: s.doc.annotations.map((a) => (a.id === id ? { ...a, ...patch } : a)),
      }),
    })),
});
