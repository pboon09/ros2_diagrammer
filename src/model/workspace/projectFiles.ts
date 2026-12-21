import type { DiagramDocument, DiagramFile, Package, Parameter, RosNode } from "../types.js";
import { parameterKind } from "../parameters.js";
import { effectiveNamespace } from "../resolve.js";
import type { WorkspaceFile } from "./types.js";

export interface FileDestination {
  dir: string;
  name: string;
  skip: boolean;
  reason: string;
  install: "share" | "program" | "module" | "none";
}

const cleanName = (name: string) => name.trim().split(/[\\/]/).pop()?.replace(/\s+/g, "_") || "file";

export function fileDestination(rawName: string, fileType: string): FileDestination {
  const name = cleanName(rawName);
  const lower = name.toLowerCase();
  const to = (dir: string, install: FileDestination["install"] = "none"): FileDestination => ({
    dir,
    name,
    skip: false,
    reason: "",
    install,
  });
  const skip = (reason: string): FileDestination => ({ dir: "", name, skip: true, reason, install: "none" });

  if (lower === "package.xml" || lower === "cmakelists.txt") return skip(`${name} is generated for every package, so this card is not written.`);
  switch (fileType) {
    case "launch":
      return to("launch", "share");
    case "yaml":
    case "json":
      return to("config", "share");
    case "xml":
      return to("config", "share");
    case "urdf":
    case "xacro":
      return to("urdf", "share");
    case "rviz":
      return to("rviz", "share");
    case "shell":
      return to("scripts", "program");
    case "python":
      return to("<module>", "module");
    case "cpp":
    case "c":
      return /\.(h|hh|hpp|hxx)$/.test(lower) ? to("include/<pkg>") : to("src");
    case "cmake":
      return to("cmake");
    case "markdown":
      return lower === "readme.md" ? to("") : to("docs");
    case "interface":
      return skip("Define messages, services and actions in the Interfaces panel, so they are generated and built.");
    case "pcd":
      return skip("Point cloud maps are binary data. Add the real file to the package yourself.");
    case "rust":
      return skip("Rust packages are not generated.");
    default:
      return to("");
  }
}

const comment = (prefix: string, text: string) =>
  text
    .trim()
    .split("\n")
    .filter(Boolean)
    .map((line) => `${prefix} ${line}`);

function yamlScalar(value: string, scalar: string): string {
  const v = value.trim();
  if (scalar === "bool") return /^(true|1|yes|on)$/i.test(v) ? "true" : "false";
  if (scalar === "int") return /^-?\d+$/.test(v) ? v : "0";
  if (scalar === "double") return /^-?\d+(\.\d+)?([eE][-+]?\d+)?$/.test(v) ? (v.includes(".") || /e/i.test(v) ? v : `${v}.0`) : "0.0";
  return JSON.stringify(v.replace(/^["']|["']$/g, ""));
}

function yamlValue(parameter: Parameter): string {
  const kind = parameterKind(parameter.type);
  const raw = parameter.defaultValue ?? "";
  if (!kind.array) return raw.trim() === "" && kind.scalar !== "string" ? yamlScalar("", kind.scalar) : yamlScalar(raw, kind.scalar);
  const items = raw
    .replace(/^\s*\[|\]\s*$/g, "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
  return `[${items.map((item) => yamlScalar(item, kind.scalar)).join(", ")}]`;
}

function paramsYaml(file: DiagramFile, nodes: RosNode[], pkg: Package | null, pkgName: string) {
  const lines = [
    ...comment("#", file.description),
    `# Parameters for ${pkgName}. Load with:`,
    `#   ros2 run ${pkgName} <executable> --ros-args --params-file $(ros2 pkg prefix ${pkgName})/share/${pkgName}/config/${cleanName(file.name)}`,
  ];
  const withParams = nodes.filter((n) => n.parameters.length > 0);
  if (withParams.length === 0) {
    lines.push("/**:", "  ros__parameters: {}", "");
    return lines.join("\n");
  }
  for (const node of withParams) {
    const ns = effectiveNamespace(node, pkg).replace(/\/$/, "");
    lines.push(`${ns ? `${ns}/` : ""}${node.nodeName}:`, "  ros__parameters:");
    for (const p of node.parameters) {
      if (p.description.trim()) lines.push(...comment("    #", p.description));
      lines.push(`    ${p.name}: ${yamlValue(p)}`);
    }
  }
  lines.push("");
  return lines.join("\n");
}

function starter(file: DiagramFile, dest: FileDestination, ctx: { nodes: RosNode[]; pkg: Package | null; pkgName: string }) {
  const lower = dest.name.toLowerCase();
  const base = dest.name.replace(/\.[^.]+$/, "").replace(/\.launch$/, "");
  switch (file.fileType) {
    case "yaml":
      return paramsYaml(file, ctx.nodes, ctx.pkg, ctx.pkgName);
    case "json":
      return "{}\n";
    case "xml":
      return ['<?xml version="1.0"?>', ...(file.description.trim() ? [`<!-- ${file.description.trim()} -->`] : []), ""].join("\n");
    case "urdf":
    case "xacro":
      return [
        '<?xml version="1.0"?>',
        ...(file.description.trim() ? [`<!-- ${file.description.trim()} -->`] : []),
        file.fileType === "xacro"
          ? `<robot name="${ctx.pkgName}" xmlns:xacro="http://www.ros.org/wiki/xacro">`
          : `<robot name="${ctx.pkgName}">`,
        '  <link name="base_link"/>',
        "</robot>",
        "",
      ].join("\n");
    case "rviz":
      return [
        ...comment("#", file.description),
        "Panels: []",
        "Visualization Manager:",
        "  Class: \"\"",
        "  Displays:",
        "    - Class: rviz_default_plugins/Grid",
        "      Enabled: true",
        "      Name: Grid",
        "    - Class: rviz_default_plugins/TF",
        "      Enabled: true",
        "      Name: TF",
        "  Global Options:",
        "    Fixed Frame: map",
        "  Name: root",
        "",
      ].join("\n");
    case "shell":
      return ["#!/usr/bin/env bash", ...comment("#", file.description), "set -euo pipefail", ""].join("\n");
    case "python":
      return [file.description.trim() ? `"""${file.description.trim()}"""` : `"""Helper module for ${ctx.pkgName}."""`, ""].join("\n");
    case "cpp":
    case "c":
      return /\.(h|hh|hpp|hxx)$/.test(lower)
        ? ["#pragma once", ...comment("//", file.description), ""].join("\n")
        : [...comment("//", file.description), "// Not built yet: add this file to a target in CMakeLists.txt.", ""].join("\n");
    case "cmake":
      return [...comment("#", file.description), ""].join("\n");
    case "markdown":
      return [`# ${base}`, "", ...(file.description.trim() ? [file.description.trim(), ""] : [])].join("\n");
    case "launch":
      return [
        ...comment("#", file.description),
        "from launch import LaunchDescription",
        "",
        "",
        "def generate_launch_description():",
        "    return LaunchDescription([])",
        "",
      ].join("\n");
    default:
      return file.description.trim() ? `${file.description.trim()}\n` : "";
  }
}

export interface ProjectFiles {
  files: WorkspaceFile[];
  shareDirs: string[];
  programs: string[];
  mainLaunch: string | null;
  skipped: { file: DiagramFile; reason: string }[];
}

export function planProjectFiles(
  doc: DiagramDocument,
  pkg: Package | null,
  pkgName: string,
  dir: string,
  nodes: RosNode[],
  taken: Set<string>,
): ProjectFiles {
  const out: ProjectFiles = { files: [], shareDirs: [], programs: [], mainLaunch: null, skipped: [] };
  if (!pkg) return out;
  const cards = doc.files
    .filter((f) => f.packageId === pkg.id)
    .sort((a, b) => a.visual.position.y - b.visual.position.y || a.visual.position.x - b.visual.position.x);
  const share = new Set<string>();
  for (const file of cards) {
    const dest = fileDestination(file.name, file.fileType);
    if (dest.skip) {
      out.skipped.push({ file, reason: dest.reason });
      continue;
    }
    const folder = dest.dir.replace("<module>", pkgName).replace("<pkg>", pkgName);
    const rel = folder ? `${folder}/${dest.name}` : dest.name;
    const path = `${dir}/${rel}`;
    if (file.fileType === "launch" && out.mainLaunch === null && nodes.length > 0) {
      out.mainLaunch = dest.name;
      share.add("launch");
      continue;
    }
    if (taken.has(path)) {
      out.skipped.push({ file, reason: `${rel} is already generated from the diagram.` });
      continue;
    }
    taken.add(path);
    out.files.push({
      path,
      content: starter(file, dest, { nodes, pkg, pkgName }),
      ...(dest.install === "program" ? { executable: true } : {}),
    });
    if (dest.install === "share") share.add(folder);
    if (dest.install === "program") out.programs.push(rel);
  }
  out.shareDirs = [...share].sort();
  return out;
}
