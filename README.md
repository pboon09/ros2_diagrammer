<p align="center">
  <img src="public/logo-wide.png" alt="ROS2 Diagrammer" width="620">
</p>

<h1 align="center">ROS2 Diagrammer</h1>

<p align="center">
  <a href="https://github.com/pboon09/ros2_diagrammer/actions/workflows/deploy.yml"><img src="https://img.shields.io/github/actions/workflow/status/pboon09/ros2_diagrammer/deploy.yml?branch=main&label=build" alt="Build status"></a>
  <a href="https://pboon09.github.io/ros2_diagrammer/"><img src="https://img.shields.io/badge/demo-github%20pages-FD5E02" alt="Live demo"></a>
  <img src="https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white" alt="React 19">
  <img src="https://img.shields.io/badge/TypeScript-5.7-3178C6?logo=typescript&logoColor=white" alt="TypeScript 5.7">
  <img src="https://img.shields.io/badge/Vite-6-646CFF?logo=vite&logoColor=white" alt="Vite 6">
</p>

Design a ROS 2 system before you build it. Draw nodes, topics, services and
actions using real ROS 2 interface types, and watch the connections form on
their own as soon as two nodes agree on a topic name.

It runs entirely in your browser. There is no account, no upload and no server —
your diagram is saved on your own machine and leaves it only when you export a
file.

**Try it: [pboon09.github.io/ros2_diagrammer](https://pboon09.github.io/ros2_diagrammer/)**

## What it can do

- 🔌 **Connections draw themselves** — two endpoints that resolve to the same topic name become an edge, with no dragging
- 📚 **1005 real interface types** from ROS 2 Jazzy across 51 packages, or import your own workspace types
- ⚠️ **Validation as you design** — type mismatches, invalid ROS names and duplicate endpoints, each explained in a sentence
- 📤 **Export to PNG, SVG, JSON or Markdown** — the SVG is true vector with selectable text
- 🤝 **Share a diagram as one file** and merge someone else's into yours, with an optional namespace prefix
