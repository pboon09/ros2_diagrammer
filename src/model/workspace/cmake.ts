import type { CustomInterface } from "../types.js";

export function interfacePaths(interfaces: CustomInterface[]) {
  return interfaces.map((ci) => `"${ci.kind}/${ci.name}.${ci.kind}"`);
}

export function interfaceCmake(name: string, interfaces: CustomInterface[], deps: string[]) {
  return [
    "cmake_minimum_required(VERSION 3.8)",
    `project(${name})`,
    "",
    "find_package(ament_cmake REQUIRED)",
    "find_package(rosidl_default_generators REQUIRED)",
    ...deps.map((d) => `find_package(${d} REQUIRED)`),
    "",
    "rosidl_generate_interfaces(${PROJECT_NAME}",
    ...interfacePaths(interfaces).map((p) => `  ${p}`),
    ...(deps.length ? [`  DEPENDENCIES ${deps.join(" ")}`] : []),
    ")",
    "",
    "ament_export_dependencies(rosidl_default_runtime)",
    "ament_package()",
    "",
  ].join("\n");
}

export interface Executables {
  python: string[];
  cpp: { exe: string; deps: string[] }[];
  components: { target: string; source: string; plugin: string; deps: string[] }[];
}

export function mixedCmake(
  name: string,
  exes: Executables,
  deps: string[],
  interfaces: CustomInterface[],
  ifaceDeps: string[],
  extras: { shareDirs: string[]; programs: string[] } = { shareDirs: ["launch"], programs: [] },
) {
  const lines = [
    "cmake_minimum_required(VERSION 3.5)",
    `project(${name})`,
    "",
    "# Default to C99",
    "if(NOT CMAKE_C_STANDARD)",
    "  set(CMAKE_C_STANDARD 99)",
    "endif()",
    "",
    "# Default to C++17 (rclcpp needs it since Humble)",
    "if(NOT CMAKE_CXX_STANDARD)",
    "  set(CMAKE_CXX_STANDARD 17)",
    "endif()",
    "",
    'if(CMAKE_COMPILER_IS_GNUCXX OR CMAKE_CXX_COMPILER_ID MATCHES "Clang")',
    "  add_compile_options(-Wall -Wextra -Wpedantic)",
    "endif()",
    "",
    "################ FIND DEPENDENCIES  #################",
    "find_package(ament_cmake REQUIRED)\t\t# cpp (optional)",
    "find_package(ament_cmake_python REQUIRED)   \t# python (optional)",
    ...deps.map((d) => `find_package(${d} REQUIRED)`),
  ];
  if (interfaces.length) lines.push("find_package(rosidl_default_generators REQUIRED)");
  lines.push("######################################################", "");

  if (interfaces.length) {
    lines.push(
      "# Generate this package's own interfaces",
      "rosidl_generate_interfaces(${PROJECT_NAME}",
      ...interfacePaths(interfaces).map((p) => `  ${p}`),
      ...(ifaceDeps.length ? [`  DEPENDENCIES ${ifaceDeps.join(" ")}`] : []),
      ")",
      "rosidl_get_typesupport_target(cpp_typesupport_target ${PROJECT_NAME} rosidl_typesupport_cpp)",
      "",
    );
  }

  lines.push("# Install Python Module", "ament_python_install_package(${PROJECT_NAME})", "");
  if (exes.python.length) {
    lines.push(
      "# Install Python executables",
      "install(PROGRAMS",
      ...exes.python.map((p) => `  scripts/${p}.py`),
      "  DESTINATION lib/${PROJECT_NAME}",
      ")",
      "",
    );
  }

  if (extras.programs.length) {
    lines.push(
      "# Install scripts",
      "install(PROGRAMS",
      ...extras.programs.map((p) => `  ${p}`),
      "  DESTINATION lib/${PROJECT_NAME}",
      ")",
      "",
    );
  }

  lines.push("# Include Cpp \"include\" directory", "include_directories(include)", "");
  if (exes.cpp.length) {
    lines.push("# Create Cpp executables");
    for (const { exe, deps: exeDeps } of exes.cpp) {
      lines.push(`add_executable(${exe} src/${exe}.cpp)`);
      lines.push(`ament_target_dependencies(${exe} ${exeDeps.join(" ")})`);
      if (interfaces.length) lines.push(`target_link_libraries(${exe} "\${cpp_typesupport_target}")`);
    }
    lines.push(
      "",
      "# Install Cpp executables",
      "install(TARGETS",
      ...exes.cpp.map((c) => `  ${c.exe}`),
      "  DESTINATION lib/${PROJECT_NAME}",
      ")",
      "",
    );
  }
  if (exes.components.length) {
    lines.push("# Create Cpp components (loaded into a container at launch)");
    for (const { target, source, plugin, deps: libDeps } of exes.components) {
      lines.push(`add_library(${target} SHARED src/${source}.cpp)`);
      lines.push(`ament_target_dependencies(${target} ${libDeps.join(" ")})`);
      if (interfaces.length) lines.push(`target_link_libraries(${target} "\${cpp_typesupport_target}")`);
      lines.push(`rclcpp_components_register_nodes(${target} "${plugin}")`);
    }
    lines.push(
      "",
      "# Install Cpp components",
      "install(TARGETS",
      ...exes.components.map((c) => `  ${c.target}`),
      "  ARCHIVE DESTINATION lib",
      "  LIBRARY DESTINATION lib",
      "  RUNTIME DESTINATION bin",
      ")",
      "",
    );
  }

  if (extras.shareDirs.length) {
    lines.push(
      "################ INSTALL LAUNCH, ETC #################",
      "install(DIRECTORY",
      ...extras.shareDirs.map((d) => `  ${d}`),
      "  DESTINATION share/${PROJECT_NAME})",
      "",
    );
  }
  if (interfaces.length) lines.push("ament_export_dependencies(rosidl_default_runtime)");
  lines.push("ament_package()", "");
  return lines.join("\n");
}

export function filesCmake(name: string, extras: { shareDirs: string[]; programs: string[] }) {
  const lines = ["cmake_minimum_required(VERSION 3.5)", `project(${name})`, "", "find_package(ament_cmake REQUIRED)", ""];
  if (extras.programs.length) {
    lines.push("install(PROGRAMS", ...extras.programs.map((p) => `  ${p}`), "  DESTINATION lib/${PROJECT_NAME}", ")", "");
  }
  if (extras.shareDirs.length) {
    lines.push("install(DIRECTORY", ...extras.shareDirs.map((d) => `  ${d}`), "  DESTINATION share/${PROJECT_NAME})", "");
  }
  lines.push("ament_package()", "");
  return lines.join("\n");
}
