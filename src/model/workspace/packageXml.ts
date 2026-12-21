import type { Package } from "../types.js";

export function packageXml(pkg: Package | null, name: string, deps: string[], opts: { rosidl: boolean; cmakePython: boolean }) {
  const maintainerName = pkg?.maintainer.name.trim() || "todo";
  const typed = pkg?.maintainer.email.trim() ?? "";
  const maintainerEmail = CATKIN_EMAIL.test(typed) ? typed : "todo@todo.todo";
  const lines = [
    '<?xml version="1.0"?>',
    '<?xml-model href="http://download.ros.org/schema/package_format3.xsd" schematypens="http://www.w3.org/2001/XMLSchema"?>',
    '<package format="3">',
    `  <name>${name}</name>`,
    `  <version>${pkg?.version.trim() || "0.0.0"}</version>`,
    `  <description>${escapeXml(pkg?.description.trim() || "TODO: Package description")}</description>`,
    `  <maintainer email="${escapeXml(maintainerEmail)}">${escapeXml(maintainerName)}</maintainer>`,
    `  <license>${escapeXml(pkg?.license.trim() || "TODO: License declaration")}</license>`,
    "",
    "  <buildtool_depend>ament_cmake</buildtool_depend>",
  ];
  if (opts.cmakePython) lines.push("  <buildtool_depend>ament_cmake_python</buildtool_depend>");
  if (opts.rosidl) lines.push("  <buildtool_depend>rosidl_default_generators</buildtool_depend>");
  lines.push("");
  for (const dep of deps) lines.push(`  <depend>${dep}</depend>`);
  if (opts.rosidl) {
    lines.push("", "  <exec_depend>rosidl_default_runtime</exec_depend>", "  <member_of_group>rosidl_interface_packages</member_of_group>");
  }
  lines.push(
    "",
    "  <test_depend>ament_lint_auto</test_depend>",
    "  <test_depend>ament_lint_common</test_depend>",
    "",
    "  <export>",
    "    <build_type>ament_cmake</build_type>",
    "  </export>",
    "</package>",
    "",
  );
  return lines.join("\n");
}

export const CATKIN_EMAIL =
  /^[-a-zA-Z0-9_%+]+(\.[-a-zA-Z0-9_%+]+)*@[-a-zA-Z0-9%]+(\.[-a-zA-Z0-9%]+)*\.[a-zA-Z]{2,}$/;

export const escapeXml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
