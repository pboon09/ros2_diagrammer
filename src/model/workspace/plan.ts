import type { CustomInterface, DiagramDocument, Package, RosNode } from "../types.js";
import { effectiveNamespace } from "../resolve.js";
import type { WorkspaceFile, WorkspacePlan } from "./types.js";
import { DEFAULT_DISTRO, DEFAULT_PACKAGE_NAME, executableStem, nodeClassName, nodeKind, toIdentifier, toPackageName, uniqueName } from "./names.js";
import { resolveEndpoints } from "./interfaceRef.js";
import { pythonNode } from "./pythonNode.js";
import { cppNode } from "./cppNode.js";
import { fieldDependencies, interfaceFile, rewriteFieldPackages, rewritePackage } from "./interfaceFiles.js";
import { packageXml } from "./packageXml.js";
import { filesCmake, interfaceCmake, mixedCmake } from "./cmake.js";
import type { Executables } from "./cmake.js";
import { launchFile } from "./launch.js";
import type { LaunchEntry } from "./launch.js";
import { workspaceReadme } from "./readme.js";
import { planProjectFiles } from "./projectFiles.js";

interface PlanContext {
  doc: DiagramDocument;
  nameOf: Map<string, string>;
  files: WorkspaceFile[];
  summary: WorkspacePlan["packages"];
  skipped: WorkspacePlan["skipped"];
}

interface NodePackage {
  pkg: Package | null;
  name: string;
  dir: string;
  deps: Set<string>;
  exes: Executables;
  launchEntries: LaunchEntry[];
  usedExes: Set<string>;
}

function planInterfacePackage(
  { files, summary }: PlanContext,
  pkg: Package,
  name: string,
  dir: string,
  fixedInterfaces: CustomInterface[],
  ifaceDeps: string[],
): void {
  for (const ci of fixedInterfaces) files.push({ path: `${dir}/${ci.kind}/${ci.name}.${ci.kind}`, content: interfaceFile(ci) });
  files.push({ path: `${dir}/CMakeLists.txt`, content: interfaceCmake(name, fixedInterfaces, ifaceDeps) });
  files.push({
    path: `${dir}/package.xml`,
    content: packageXml(pkg, name, ifaceDeps, { rosidl: true, cmakePython: false }),
  });
  summary.push({ name, kind: "interface", nodes: 0, interfaces: fixedInterfaces.length, launch: null, extraFiles: [] });
}

function planFilesOnlyPackage(
  { doc, files, summary, skipped }: PlanContext,
  pkg: Package | null,
  name: string,
  dir: string,
  nodes: RosNode[],
): void {
  const project = planProjectFiles(doc, pkg, name, dir, nodes, new Set([`${dir}/CMakeLists.txt`, `${dir}/package.xml`]));
  files.push(...project.files);
  for (const s of project.skipped) skipped.push({ name: s.file.name, reason: s.reason });
  files.push({ path: `${dir}/CMakeLists.txt`, content: filesCmake(name, project) });
  files.push({ path: `${dir}/package.xml`, content: packageXml(pkg, name, [], { rosidl: false, cmakePython: false }) });
  summary.push({
    name,
    kind: "pkg",
    nodes: 0,
    interfaces: 0,
    launch: null,
    extraFiles: project.files.map((f) => f.path.slice(dir.length + 1)),
  });
}

function planNode({ doc, nameOf, files }: PlanContext, target: NodePackage, node: RosNode): void {
  const { pkg, name, dir, deps, exes, launchEntries, usedExes } = target;
  const endpoints = resolveEndpoints(doc, node).map((r) => ({
    ...r,
    type: { ...r.type, pkg: rewritePackage(r.type.pkg, doc, nameOf) },
  }));
  const typeDeps = new Set(endpoints.map((r) => r.type.pkg).filter((p) => p !== name));
  const usesAction = endpoints.some((r) => r.endpoint.role.startsWith("action"));
  for (const d of typeDeps) deps.add(d);
  if (usesAction) deps.add("rclcpp_action");

  const exe = uniqueName(toIdentifier(executableStem(node), "node"), usedExes);
  usedExes.add(exe);
  const namespace = effectiveNamespace(node, pkg);
  const kind = nodeKind(node);
  const hasCpp = node.language === "cpp";
  const asComponent = kind === "component" && hasCpp;
  const launchMode = (lang: "py" | "cpp"): LaunchEntry["mode"] =>
    kind === "lifecycle" ? "lifecycle" : kind === "component" && lang === "cpp" ? "component" : "node";

  if (node.language === "python") {
    files.push({
      path: `${dir}/scripts/${exe}.py`,
      content: pythonNode(node, endpoints, { distro: doc.document.rosDistro || DEFAULT_DISTRO }),
      executable: true,
    });
    exes.python.push(exe);
    if (!asComponent) launchEntries.push({ executable: `${exe}.py`, node, namespace, mode: launchMode("py") });
  }
  if (hasCpp) {
    files.push({ path: `${dir}/src/${exe}.cpp`, content: cppNode(node, endpoints, { pkgName: name }) });
    const exeDeps = [
      "rclcpp",
      ...(usesAction ? ["rclcpp_action"] : []),
      ...(kind === "lifecycle" ? ["rclcpp_lifecycle"] : []),
      ...(asComponent ? ["rclcpp_components"] : []),
      ...[...typeDeps].sort(),
    ];
    if (kind === "lifecycle") deps.add("rclcpp_lifecycle");
    if (asComponent) {
      deps.add("rclcpp_components");
      const plugin = `${name}::${nodeClassName(node)}`;
      exes.components.push({ target: `${exe}_component`, source: exe, plugin, deps: exeDeps });
      launchEntries.push({ executable: exe, node, namespace, mode: "component", plugin });
    } else {
      exes.cpp.push({ exe, deps: exeDeps });
      launchEntries.push({ executable: exe, node, namespace, mode: launchMode("cpp") });
    }
  }
}

export function planWorkspace(doc: DiagramDocument, workspaceName: string): WorkspacePlan {
  const root = `${workspaceName}/src`;
  const files: WorkspaceFile[] = [];
  const summary: WorkspacePlan["packages"] = [];
  const skipped: WorkspacePlan["skipped"] = [];
  for (const file of doc.files) {
    const owner = file.packageId ? doc.packages.find((p) => p.id === file.packageId) : null;
    if (!owner) skipped.push({ name: file.name, reason: "Not in a package, so it stays in the drawing only." });
  }

  const takenNames = new Set<string>();
  const unique = (base: string) => {
    const name = uniqueName(base, takenNames);
    takenNames.add(name);
    return name;
  };
  const nameOf = new Map<string, string>();
  for (const pkg of doc.packages) nameOf.set(pkg.id, unique(toPackageName(pkg.name, DEFAULT_PACKAGE_NAME)));
  const ctx: PlanContext = { doc, nameOf, files, summary, skipped };

  const looseNodes = doc.nodes.filter((n) => n.packageId === null || !nameOf.has(n.packageId));
  const loosePackage = looseNodes.length
    ? unique(toPackageName(`${workspaceName}_pkg`, DEFAULT_PACKAGE_NAME))
    : null;

  const groups: { pkg: Package | null; name: string }[] = [
    ...doc.packages.map((pkg) => ({ pkg, name: nameOf.get(pkg.id)! })),
    ...(loosePackage ? [{ pkg: null, name: loosePackage }] : []),
  ];

  for (const { pkg, name } of groups) {
    const nodes = pkg ? doc.nodes.filter((n) => n.packageId === pkg.id) : looseNodes;
    const interfaces = pkg ? doc.customInterfaces.filter((ci) => ci.packageId === pkg.id) : [];
    const pkgFiles = pkg ? doc.files.filter((f) => f.packageId === pkg.id) : [];
    const interfaceOnly = pkg?.kind === "interface" && nodes.length === 0;
    if (interfaceOnly) {
      for (const f of pkgFiles) skipped.push({ name: f.name, reason: `${pkg.name} is an interface package; move the file to a node package.` });
    }
    const hasFiles = !interfaceOnly && pkgFiles.length > 0;
    if (nodes.length === 0 && interfaces.length === 0 && !hasFiles) continue;
    const dir = `${root}/${name}`;
    const fixedInterfaces = interfaces.map((ci) => rewriteFieldPackages(ci, doc, nameOf));
    const ifaceDeps = [...fieldDependencies(fixedInterfaces, name)].sort();

    if (pkg?.kind === "interface" && nodes.length === 0) {
      planInterfacePackage(ctx, pkg, name, dir, fixedInterfaces, ifaceDeps);
      continue;
    }

    const codeCards = !!pkg && doc.files.some((f) => f.packageId === pkg.id && ["python", "cpp", "c"].includes(f.fileType));
    if (nodes.length === 0 && interfaces.length === 0 && !codeCards) {
      planFilesOnlyPackage(ctx, pkg, name, dir, nodes);
      continue;
    }

    const deps = new Set<string>(["rclcpp", "rclpy", ...ifaceDeps]);
    const exes: Executables = { python: [], cpp: [], components: [] };
    const launchEntries: LaunchEntry[] = [];
    const usedExes = new Set<string>();

    for (const node of nodes) planNode(ctx, { pkg, name, dir, deps, exes, launchEntries, usedExes }, node);

    for (const ci of fixedInterfaces) files.push({ path: `${dir}/${ci.kind}/${ci.name}.${ci.kind}`, content: interfaceFile(ci) });
    const reserved = ["CMakeLists.txt", "package.xml", `${name}/__init__.py`, `include/${name}/${name}.hpp`];
    const taken = new Set([...files.map((f) => f.path), ...reserved.map((r) => `${dir}/${r}`)]);
    const project = planProjectFiles(doc, pkg, name, dir, nodes, taken);
    files.push(...project.files);
    for (const s of project.skipped) skipped.push({ name: s.file.name, reason: s.reason });
    const launchName = nodes.length ? (project.mainLaunch ?? `${name}.launch.py`) : null;
    const shareDirs = [...new Set([...(launchName ? ["launch"] : []), ...project.shareDirs])].sort();
    const depList = [...deps].filter((d) => d !== name).sort();
    files.push({
      path: `${dir}/CMakeLists.txt`,
      content: mixedCmake(name, exes, depList, fixedInterfaces, ifaceDeps, { shareDirs, programs: project.programs }),
    });
    files.push({
      path: `${dir}/package.xml`,
      content: packageXml(pkg, name, depList, { rosidl: interfaces.length > 0, cmakePython: true }),
    });
    files.push({ path: `${dir}/${name}/__init__.py`, content: "" });
    files.push({ path: `${dir}/include/${name}/${name}.hpp`, content: `#pragma once\n` });
    if (launchName) files.push({ path: `${dir}/launch/${launchName}`, content: launchFile(name, launchEntries) });
    summary.push({
      name,
      kind: "pkg",
      nodes: nodes.length,
      interfaces: interfaces.length,
      launch: launchName,
      extraFiles: project.files.map((f) => f.path.slice(dir.length + 1)),
    });
  }

  files.push({ path: `${workspaceName}/README.md`, content: workspaceReadme(workspaceName, doc, summary) });
  return { packages: summary, files, skipped };
}
