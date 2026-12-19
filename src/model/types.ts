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
/**
 * Orthogonal only. Curved routing through arbitrary points needs spline work
 * that kept breaking; a list of horizontal and vertical segments does not.
 */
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

export interface Endpoint {
  id: string;
  nodeId: string;
  role: EndpointRole;
  /** Stored without a leading slash unless nameScope is "absolute". */
  name: string;
  nameScope: NameScope;
  interface: string;
  note: string;
}

export interface Parameter {
  id: string;
  name: string;
  type: string;
  defaultValue: string | null;
  description: string;
}

export type SectionKey = EndpointRole | "parameters";

export interface RosNode {
  id: string;
  packageId: string | null;
  executable: string;
  nodeName: string;
  /** null = inherit the package namespace; "" = explicitly root. */
  namespaceOverride: string | null;
  description: string;
  language: "python" | "cpp" | "both";
  parameters: Parameter[];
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
    /** Optional so documents written before styling existed still validate. */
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

/** An edge the user drew. There is no other kind. */
export interface ManualConnection {
  id: string;
  sourceElementId: string;
  targetElementId: string;
  communication: CommunicationKind;
  label: string | null;
  visual: EdgeVisual;
  /**
   * The routing of an automatic arrow the user adjusted. Only where it runs is
   * kept: its names, colour and heads are re-derived from the endpoints, and it
   * is drawn only while the two nodes still share something.
   */
  auto?: boolean;
}

export type ArrowStyle = "none" | "open" | "filled";

export interface EdgeVisual {
  shape?: EdgeShape;
  color?: string;
  strokeWidth?: number;
  /** Supersedes `dashed`, which is kept so an older file still reads. */
  lineStyle?: "solid" | "dashed" | "dotted";
  dashed?: boolean;
  arrowStartStyle?: ArrowStyle;
  arrowEndStyle?: ArrowStyle;
  arrowStart?: boolean;
  arrowEnd?: boolean;
  /**
   * One delta per movable segment, measured from that segment's default
   * position, so moving either element keeps the user's routing shape.
   */
  segmentOffsets?: number[];
  /** Retired with the curved shapes; read so an older document still opens. */
  waypoints?: Vec2[];
  sourceHandle?: HandleSide;
  targetHandle?: HandleSide;
  /**
   * Where along the chosen side the line attaches, 0 at the top or left edge
   * and 1 at the bottom or right. 0.5 is the middle of the side.
   */
  sourceOffset?: number;
  targetOffset?: number;
  label?: string | null;
  labelPosition?: number;
  hidden?: boolean;
}

/**
 * Retired with automatic pairing. Kept as a type so an old document can be
 * read and migrated into connections[]; never written.
 * Key format: `${sourceEndpointId}->${targetEndpointId}`.
 */
export type EdgeOverrides = Record<string, EdgeVisual>;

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
  kind: "msg" | "srv" | "action";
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
  packages: Package[];
  nodes: RosNode[];
  /** Flat table. Array position is the ordering; same-node entries stay contiguous. */
  endpoints: Endpoint[];
  devices: Device[];
  files: DiagramFile[];
  annotations: Annotation[];
  /** Every edge is drawn by hand and stored here. Nothing is computed. */
  connections: ManualConnection[];
  customInterfaces: CustomInterface[];
  assets: Record<string, AssetRecord>;
}

export interface AssetRecord {
  mimeType: string;
  dataUrl: string;
  fileName: string;
  byteSize: number;
}

export const overrideKey = (sourceEndpointId: string, targetEndpointId: string) =>
  `${sourceEndpointId}->${targetEndpointId}`;
