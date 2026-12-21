import type { CSSProperties, ComponentType } from "react";
import {
  Add as C_Add,
  AlignBoxBottomCenter as C_AlignBoxBottomCenter,
  AlignBoxMiddleCenter as C_AlignBoxMiddleCenter,
  AlignBoxTopCenter as C_AlignBoxTopCenter,
  AlignHorizontalCenter as C_AlignHorizontalCenter,
  AlignHorizontalLeft as C_AlignHorizontalLeft,
  AlignHorizontalRight as C_AlignHorizontalRight,
  AlignVerticalBottom as C_AlignVerticalBottom,
  AlignVerticalCenter as C_AlignVerticalCenter,
  AlignVerticalTop as C_AlignVerticalTop,
  Application as C_Application,
  ArrowLeft as C_ArrowLeft,
  ArrowRight as C_ArrowRight,
  ArrowsHorizontal as C_ArrowsHorizontal,
  BatteryFull as C_BatteryFull,
  BringToFront as C_BringToFront,
  Camera as C_Camera,
  Checkmark as C_Checkmark,
  ChevronDown as C_ChevronDown,
  ChevronRight as C_ChevronRight,
  Chip as C_Chip,
  Close as C_Close,
  RecentlyViewed as C_RecentlyViewed,
  Code as C_Code,
  CollapseAll as C_CollapseAll,
  ConnectionSignal as C_ConnectionSignal,
  Copy as C_Copy,
  CopyFile as C_CopyFile,
  Cursor_1 as C_Cursor_1,
  Cut as C_Cut,
  DataBase as C_DataBase,
  DataShare as C_DataShare,
  DistributeHorizontalCenter as C_DistributeHorizontalCenter,
  DistributeVerticalCenter as C_DistributeVerticalCenter,
  Document as C_Document,
  DocumentAdd as C_DocumentAdd,
  DocumentBlank as C_DocumentBlank,
  DocumentDownload as C_DocumentDownload,
  DocumentExport as C_DocumentExport,
  DocumentImport as C_DocumentImport,
  Download as C_Download,
  Edit as C_Edit,
  Email as C_Email,
  ErrorOutline as C_ErrorOutline,
  ExpandAll as C_ExpandAll,
  Export as C_Export,
  Eyedropper as C_Eyedropper,
  FitToScreen as C_FitToScreen,
  Flow as C_Flow,
  FlowConnection as C_FlowConnection,
  Folder as C_Folder,
  Fork as C_Fork,
  Grid as C_Grid,
  GroupObjects as C_GroupObjects,
  Help as C_Help,
  Home as C_Home,
  Image as C_Image,
  Information as C_Information,
  Json as C_Json,
  Keyboard as C_Keyboard,
  Launch as C_Launch,
  Layers as C_Layers,
  Location as C_Location,
  Locked as C_Locked,
  LogoGithub as C_LogoGithub,
  Map as C_Map,
  Meter as C_Meter,
  Moon as C_Moon,
  Move as C_Move,
  OverflowMenuHorizontal as C_OverflowMenuHorizontal,
  Package as C_Package,
  Paste as C_Paste,
  Pin as C_Pin,
  PinFilled as C_PinFilled,
  Plug as C_Plug,
  Radar as C_Radar,
  Redo as C_Redo,
  Renew as C_Renew,
  Reset as C_Reset,
  Rocket as C_Rocket,
  RotateClockwise as C_RotateClockwise,
  Scan as C_Scan,
  Script as C_Script,
  Search as C_Search,
  SelectWindow as C_SelectWindow,
  SendToBack as C_SendToBack,
  Settings as C_Settings,
  SettingsAdjust as C_SettingsAdjust,
  SquareOutline as C_SquareOutline,
  Subtract as C_Subtract,
  Sun as C_Sun,
  Terminal as C_Terminal,
  TextAlignCenter as C_TextAlignCenter,
  TextAlignLeft as C_TextAlignLeft,
  TextAlignRight as C_TextAlignRight,
  TextBold as C_TextBold,
  TextFont as C_TextFont,
  TextItalic as C_TextItalic,
  TextUnderline as C_TextUnderline,
  TrashCan as C_TrashCan,
  TreeViewAlt as C_TreeViewAlt,
  Undo as C_Undo,
  UngroupObjects as C_UngroupObjects,
  Unlink as C_Unlink,
  Unlocked as C_Unlocked,
  Upload as C_Upload,
  Video as C_Video,
  View as C_View,
  ViewOff as C_ViewOff,
  WarningAlt as C_WarningAlt,
  ZoomIn as C_ZoomIn,
  ZoomOut as C_ZoomOut,
} from "@carbon/icons-react";

export interface IconProps {
  size?: number;
  className?: string;
  style?: CSSProperties;
  "aria-hidden"?: boolean;
}
export type AppIcon = ComponentType<IconProps>;

const snap = (size: number) => (size <= 17 ? 16 : size <= 21 ? 20 : size <= 26 ? 24 : size);

function wrap(Glyph: ComponentType<Record<string, unknown>>, name: string): AppIcon {
  function CarbonGlyph({ size = 16, className, style, ...rest }: IconProps) {
    return (
      <Glyph
        size={snap(size)}
        className={className}
        style={{ flex: "0 0 auto", ...style }}
        aria-hidden={rest["aria-hidden"] ?? true}
      />
    );
  }
  CarbonGlyph.displayName = `Icon(${name})`;
  return CarbonGlyph;
}

type Glyph = ComponentType<Record<string, unknown>>;
const icon = (glyph: unknown, name: string) => wrap(glyph as Glyph, name);

export const Home = icon(C_Home, "Home");
export const Undo = icon(C_Undo, "Undo");
export const Redo = icon(C_Redo, "Redo");
export const Download = icon(C_Download, "Download");
export const Upload = icon(C_Upload, "Upload");
export const ChevronDown = icon(C_ChevronDown, "ChevronDown");
export const ChevronRight = icon(C_ChevronRight, "ChevronRight");
export const Sun = icon(C_Sun, "Sun");
export const Moon = icon(C_Moon, "Moon");
export const Warning = icon(C_WarningAlt, "WarningAlt");
export const ErrorIcon = icon(C_ErrorOutline, "ErrorOutline");
export const Info = icon(C_Information, "Information");
export const Close = icon(C_Close, "Close");
export const Time = icon(C_RecentlyViewed, "Earlier versions");
export const Add = icon(C_Add, "Add");
export const Subtract = icon(C_Subtract, "Subtract");
export const Search = icon(C_Search, "Search");
export const Settings = icon(C_Settings, "Settings");
export const Overflow = icon(C_OverflowMenuHorizontal, "OverflowMenuHorizontal");
export const Checkmark = icon(C_Checkmark, "Checkmark");
export const Help = icon(C_Help, "Help");
export const Keyboard = icon(C_Keyboard, "Keyboard");
export const Github = icon(C_LogoGithub, "LogoGithub");
export const Launch = icon(C_Launch, "Launch");

export const DocumentAdd = icon(C_DocumentAdd, "DocumentAdd");
export const DocumentImport = icon(C_DocumentImport, "DocumentImport");
export const DocumentExport = icon(C_DocumentExport, "DocumentExport");
export const DocumentDownload = icon(C_DocumentDownload, "DocumentDownload");
export const FileText = icon(C_Document, "Document");
export const FileCode = icon(C_Code, "Code");
export const FileJson = icon(C_Json, "Json");
export const FileBlank = icon(C_DocumentBlank, "DocumentBlank");
export const ImageExport = icon(C_Export, "Export");
export const Markdown = icon(C_Script, "Script");
export const Workspace = icon(C_TreeViewAlt, "TreeViewAlt");
export const Terminal = icon(C_Terminal, "Terminal");

export const Cursor = icon(C_Cursor_1, "Cursor_1");
export const RosNode = icon(C_Application, "Application");
export const Device = icon(C_Chip, "Chip");
export const TextTool = icon(C_TextFont, "TextFont");
export const Image = icon(C_Image, "Image");
export const Frame = icon(C_SquareOutline, "SquareOutline");
export const PackageIcon = icon(C_Package, "Package");
export const Folder = icon(C_Folder, "Folder");
export const Layers = icon(C_Layers, "Layers");
export const Tree = icon(C_TreeViewAlt, "TreeViewAlt");
export const Parameter = icon(C_SettingsAdjust, "SettingsAdjust");
export const Remap = icon(C_Fork, "Fork");
export const Lifecycle = icon(C_Renew, "Renew");
export const Component = icon(C_Plug, "Plug");
export const Qos = icon(C_ConnectionSignal, "ConnectionSignal");

export const Cut = icon(C_Cut, "Cut");
export const Copy = icon(C_Copy, "Copy");
export const Paste = icon(C_Paste, "Paste");
export const Duplicate = icon(C_CopyFile, "CopyFile");
export const Edit = icon(C_Edit, "Edit");
export const Trash = icon(C_TrashCan, "TrashCan");
export const SelectAll = icon(C_SelectWindow, "SelectWindow");
export const Lock = icon(C_Locked, "Locked");
export const Unlock = icon(C_Unlocked, "Unlocked");
export const Eye = icon(C_View, "View");
export const EyeOff = icon(C_ViewOff, "ViewOff");
export const Pin = icon(C_Pin, "Pin");
export const PinFilled = icon(C_PinFilled, "PinFilled");
export const Group = icon(C_GroupObjects, "GroupObjects");
export const Ungroup = icon(C_UngroupObjects, "UngroupObjects");
export const LeavePackage = icon(C_Unlink, "Unlink");
export const BringToFront = icon(C_BringToFront, "BringToFront");
export const SendToBack = icon(C_SendToBack, "SendToBack");
export const Reset = icon(C_Reset, "Reset");
export const Rotate = icon(C_RotateClockwise, "RotateClockwise");
export const Eyedropper = icon(C_Eyedropper, "Eyedropper");

export const AlignLeftEdges = icon(C_AlignHorizontalLeft, "AlignHorizontalLeft");
export const AlignHCenters = icon(C_AlignHorizontalCenter, "AlignHorizontalCenter");
export const AlignRightEdges = icon(C_AlignHorizontalRight, "AlignHorizontalRight");
export const AlignTopEdges = icon(C_AlignVerticalTop, "AlignVerticalTop");
export const AlignVCenters = icon(C_AlignVerticalCenter, "AlignVerticalCenter");
export const AlignBottomEdges = icon(C_AlignVerticalBottom, "AlignVerticalBottom");
export const DistributeH = icon(C_DistributeHorizontalCenter, "DistributeHorizontalCenter");
export const DistributeV = icon(C_DistributeVerticalCenter, "DistributeVerticalCenter");

export const TextBold = icon(C_TextBold, "TextBold");
export const TextItalic = icon(C_TextItalic, "TextItalic");
export const TextUnderline = icon(C_TextUnderline, "TextUnderline");
export const TextAlignLeft = icon(C_TextAlignLeft, "TextAlignLeft");
export const TextAlignCenter = icon(C_TextAlignCenter, "TextAlignCenter");
export const TextAlignRight = icon(C_TextAlignRight, "TextAlignRight");
export const TextTop = icon(C_AlignBoxTopCenter, "AlignBoxTopCenter");
export const TextMiddle = icon(C_AlignBoxMiddleCenter, "AlignBoxMiddleCenter");
export const TextBottom = icon(C_AlignBoxBottomCenter, "AlignBoxBottomCenter");

export const ZoomIn = icon(C_ZoomIn, "ZoomIn");
export const ZoomOut = icon(C_ZoomOut, "ZoomOut");
export const FitView = icon(C_FitToScreen, "FitToScreen");
export const Minimap = icon(C_Map, "Map");
export const Highlight = icon(C_DataShare, "DataShare");
export const AutoArrows = icon(C_FlowConnection, "FlowConnection");
export const Grid = icon(C_Grid, "Grid");
export const ArrowLeft = icon(C_ArrowLeft, "ArrowLeft");
export const ArrowRight = icon(C_ArrowRight, "ArrowRight");
export const ArrowsHorizontal = icon(C_ArrowsHorizontal, "ArrowsHorizontal");
export const ExpandAll = icon(C_ExpandAll, "ExpandAll");
export const CollapseAll = icon(C_CollapseAll, "CollapseAll");

export const Camera = icon(C_Camera, "Camera");
export const Video = icon(C_Video, "Video");
export const Radar = icon(C_Radar, "Radar");
export const Battery = icon(C_BatteryFull, "BatteryFull");
export const Meter = icon(C_Meter, "Meter");
export const Storage = icon(C_DataBase, "DataBase");
export const Location = icon(C_Location, "Location");
export const Move = icon(C_Move, "Move");
export const Rocket = icon(C_Rocket, "Rocket");
export const Scan = icon(C_Scan, "Scan");
export const Email = icon(C_Email, "Email");
export const Flow = icon(C_Flow, "Flow");
