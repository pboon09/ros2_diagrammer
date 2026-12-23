import type { InterfaceKind } from "./endpointKind.js";

export type EndpointRole =
  | "publisher"
  | "subscriber"
  | "serviceServer"
  | "serviceClient"
  | "actionServer"
  | "actionClient";

export const ENDPOINT_ROLES: readonly EndpointRole[] = [
  "publisher",
  "subscriber",
  "serviceServer",
  "serviceClient",
  "actionServer",
  "actionClient",
];

export type NameScope = "relative" | "absolute" | "private";
export type SectionVisibility = "auto" | "always" | "never";
export type CommunicationKind = "topic" | "service" | "action" | "physical";
export type EdgeShape = "step";
export type HandleSide = "auto" | "left" | "right" | "top" | "bottom";

export interface Vec2 {
  x: number;
  y: number;
}
export interface Size {
  width: number;
  height: number;
}

export type QosPreset =
  | "default"
  | "sensor_data"
  | "services_default"
  | "parameters"
  | "system_default"
  | "custom";
export type QosReliability = "reliable" | "best_effort";
export type QosDurability = "volatile" | "transient_local";
export type QosHistory = "keep_last" | "keep_all";

export interface QosProfile {
  preset: QosPreset;
  reliability: QosReliability;
  durability: QosDurability;
  history: QosHistory;
  depth: number;
}

export interface Endpoint {
  id: string;
  nodeId: string;
  role: EndpointRole;
  name: string;
  nameScope: NameScope;
  interface: string;
  note: string;
  qos?: QosProfile;
}

export interface Remapping {
  id: string;
  from: string;
  to: string;
}

export type NodeKind = "regular" | "lifecycle" | "component";

export interface Parameter {
  id: string;
  name: string;
  type: string;
  defaultValue: string | null;
  description: string;
}

export type SectionKey = EndpointRole | "parameters";

export type NodeLanguage = "python" | "cpp";

export interface RosNode {
  id: string;
  packageId: string | null;
  executable: string;
  nodeName: string;
  namespaceOverride: string | null;
  description: string;
  language: NodeLanguage;
  parameters: Parameter[];
  kind?: NodeKind;
  remappings?: Remapping[];
  visual: {
    position: Vec2;
    width: number;
    accentColor: string | null;
    sectionVisibility: Partial<Record<SectionKey, SectionVisibility>>;
    collapsed: boolean;
  };
}

export interface Package {
  id: string;
  name: string;
  kind: "pkg" | "interface";
  description: string;
  namespace: string;
  buildType: "ament_cmake" | "ament_python";
  maintainer: { name: string; email: string };
  license: string;
  version: string;
  visual: {
    showFrame: boolean;
    position: Vec2;
    size: Size;
    color: string;
  };
}

export interface Device {
  id: string;
  name: string;
  category: string;
  description: string;
  imageAssetId: string | null;
  visual: {
    position: Vec2;
    size: Size;
    showLabel: boolean;
    labelPosition: "below" | "above" | "inside";
    frameStyle: "none" | "solid" | "dashed";
  };
}

export interface DiagramFile {
  id: string;
  packageId?: string | null;
  name: string;
  fileType: string;
  description: string;
  visual: {
    position: Vec2;
    size: Size;
    color: string;
    borderStyle: "solid" | "dashed";
  };
}

export interface Annotation {
  id: string;
  kind: "text" | "image" | "frame";
  text: string;
  imageAssetId: string | null;
  visual: {
    position: Vec2;
    size: Size;
    fontSize: number;
    fontWeight: number;
    fontStyle?: "normal" | "italic";
    textDecoration?: "none" | "underline";
    color: string;
    align: "left" | "center" | "right";
    fill: string;
    borderColor: string;
    borderStyle: "none" | "solid" | "dashed";
    borderRadius: number;
    rotation: number;
    zIndex: number;
  };
}

export interface ManualConnection {
  id: string;
  sourceElementId: string;
  targetElementId: string;
  communication: CommunicationKind;
  label: string | null;
  visual: EdgeVisual;
  auto?: boolean;
}

export type ArrowStyle = "none" | "open" | "filled";

export interface EdgeVisual {
  shape?: EdgeShape;
  color?: string;
  strokeWidth?: number;
  lineStyle?: "solid" | "dashed" | "dotted";
  dashed?: boolean;
  arrowStartStyle?: ArrowStyle;
  arrowEndStyle?: ArrowStyle;
  arrowStart?: boolean;
  arrowEnd?: boolean;
  segmentOffsets?: number[];
  waypoints?: Vec2[];
  sourceHandle?: HandleSide;
  targetHandle?: HandleSide;
  sourceOffset?: number;
  targetOffset?: number;
  sourcePinned?: boolean;
  targetPinned?: boolean;
  label?: string | null;
  labelPosition?: number;
  hidden?: boolean;
}

export type EdgeOverrides = Record<string, EdgeVisual>;

export type LineSide = "left" | "right";
export type LineArrows = "flow" | "both" | "none";

export interface LineLayout {
  sides: Record<string, LineSide>;
  routes: Record<string, Vec2[]>;
  routeEnds?: Record<string, Vec2>;
}

export interface InterfaceField {
  id: string;
  name: string;
  type: string;
  array: { mode: "none" | "unbounded" | "fixed" | "bounded"; size?: number };
  defaultValue: string | null;
  comment: string;
}

export interface InterfaceConstant {
  id: string;
  type: string;
  name: string;
  value: string;
}

export interface InterfaceBlock {
  fields: InterfaceField[];
  constants: InterfaceConstant[];
}

export type BlockKey =
  | "message"
  | "request"
  | "response"
  | "goal"
  | "result"
  | "feedback";

export interface CustomInterface {
  id: string;
  packageId: string;
  kind: InterfaceKind;
  name: string;
  blocks: Partial<Record<BlockKey, InterfaceBlock>>;
}

export interface Settings {
  theme: "light" | "dark" | "system";
  topicNameDisplay: "resolved" | "relative";
  showInterfacePackagePrefix: boolean;
  autoConnectRequiresTypeMatch: boolean;
  defaultEdgeShape: EdgeShape;
  snapToGrid: boolean;
  gridSize: number;
  enabledInterfacePackages: string[];
  validationsEnabled: Record<string, boolean>;
  lineArrows?: LineArrows;
}

export interface DocumentMeta {
  id: string;
  name: string;
  description: string;
  rosDistro: string;
  createdAt: string;
  updatedAt: string;
  appVersion: string;
}

export interface DiagramDocument {
  formatVersion: 1;
  document: DocumentMeta;
  settings: Settings;
  lineLayout?: LineLayout;
  arrangement?: Arrangement;
  packages: Package[];
  nodes: RosNode[];
  endpoints: Endpoint[];
  devices: Device[];
  files: DiagramFile[];
  annotations: Annotation[];
  connections: ManualConnection[];
  customInterfaces: CustomInterface[];
  assets: Record<string, AssetRecord>;
}

export interface Arrangement {
  groups: string[][];
  locked: string[];
}

export interface AssetRecord {
  mimeType: string;
  dataUrl: string;
  fileName: string;
  byteSize: number;
}

export const overrideKey = (sourceEndpointId: string, targetEndpointId: string) =>
  `${sourceEndpointId}->${targetEndpointId}`;
