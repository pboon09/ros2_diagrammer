export interface WorkspaceFile {
  path: string;
  content: string;
  executable?: boolean;
}

export interface WorkspacePlan {
  packages: {
    name: string;
    kind: "pkg" | "interface";
    nodes: number;
    interfaces: number;
    launch: string | null;
    extraFiles: string[];
  }[];
  files: WorkspaceFile[];
  skipped: { name: string; reason: string }[];
}

export interface WorkspaceIssue {
  severity: "error" | "warning";
  where: string;
  message: string;
}
