<p align="center">
  <img src="public/logo-wide.png" alt="ROS2 Diagrammer" width="620">
</p>

<h1 align="center">ROS2 Diagrammer</h1>

<p align="center">
Draw your robot's architecture before you write a line of it.
</p>

<p align="center">
  <a href="https://pboon09.github.io/ros2_diagrammer/"><img src="https://img.shields.io/badge/launch-live%20app-FD5E02?style=for-the-badge&logoColor=white" alt="Live app"></a>
  <a href="https://github.com/pboon09/ros2_diagrammer/actions/workflows/deploy.yml"><img src="https://img.shields.io/github/actions/workflow/status/pboon09/ros2_diagrammer/deploy.yml?branch=main&style=for-the-badge&label=build" alt="Build"></a>
  <img src="https://img.shields.io/badge/ROS%202-22314E?style=for-the-badge&logo=ros&logoColor=white" alt="ROS2">
  <a href="https://github.com/pboon09/ros2_diagrammer/blob/main/LICENSE"><img src="https://img.shields.io/badge/license-MIT-555?style=for-the-badge" alt="License"></a>
</p>

A whiteboard that speaks ROS2. Drop in nodes, wire them up, and pick your topic
types from the same 1,000-odd interfaces your workspace actually compiles
against.

<p align="center">
  <a href="https://pboon09.github.io/ros2_diagrammer/">
    <img src="https://img.shields.io/badge/%E2%86%92%20Open%20ROS2%20Diagrammer-FD5E02?style=for-the-badge&labelColor=1C2026" alt="Open ROS2 Diagrammer">
  </a>
</p>

<p align="center">
  <a href="https://youtu.be/UHsm5op6PIs"><img src="media/thumbnail.png" alt="Watch the 47 s demo on YouTube" width="720"></a>
</p>

## What it can do

| Step | What you do | What you get |
|---|---|---|
| 🎨 **Draw** | Add nodes, packages, sensors, motors and files, then drag, group and lock them | Publishers, subscribers, services and actions, each with its own colour |
| ⚠️ **Check** | Type topic names and message types | Real ROS2 Jazzy types, or your own imported ones. Bad names, duplicates, unknown types and QoS settings that block a message show up as you type |
| 🔦 **Trace** | Click a topic | Every node that sends or receives it lights up, and arrows join rows that share a name |
| 📦 **Ship** | Export | PNG or SVG for a report, JSON for a teammate, Markdown for an AI review, or a ROS2 workspace with packages and starter node code |

## Run it locally

Needs Node.js 22.

```bash
npm install
npm run dev
```

`npm run build` checks the types and writes the site to `dist/`.

## Contributors

<a href="https://github.com/pboon09/ros2_diagrammer/graphs/contributors">
  <img src="https://contrib.rocks/image?repo=pboon09/ros2_diagrammer" alt="Contributors">
</a>
