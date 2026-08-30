#!/usr/bin/env python3
"""Export the interfaces available in the user's own workspace.

    source ~/my_ws/install/setup.bash
    python3 tools/export-my-interfaces.py --output my_interfaces.json

Scans the colcon overlays first so a locally built package shadows the base
distro copy of the same type.
"""

from __future__ import annotations

import argparse
import datetime as dt
import os
from pathlib import Path

from interface_scan import deduplicate, scan_share, write_db


def share_roots() -> list[Path]:
    roots: list[Path] = []
    for prefix in os.environ.get("COLCON_PREFIX_PATH", "").split(os.pathsep):
        if prefix:
            roots.append(Path(prefix) / "share")
    for prefix in os.environ.get("AMENT_PREFIX_PATH", "").split(os.pathsep):
        if prefix:
            roots.append(Path(prefix) / "share")
    distro = os.environ.get("ROS_DISTRO")
    if distro:
        roots.append(Path(f"/opt/ros/{distro}/share"))
    seen: list[Path] = []
    for root in roots:
        if root not in seen:
            seen.append(root)
    return seen


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--output", default="my_interfaces.json")
    parser.add_argument("--distro", default=os.environ.get("ROS_DISTRO", "unknown"))
    args = parser.parse_args()

    roots = share_roots()
    if not roots:
        print("No ROS environment found. Source your workspace first.")
        return 1

    entries: list[dict] = []
    for root in roots:
        entries.extend(scan_share(root))
    entries = deduplicate(entries)
    if not entries:
        print(f"No interface files found under: {', '.join(str(r) for r in roots)}")
        return 1

    generated_at = dt.datetime.now(dt.timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")
    write_db(Path(args.output), args.distro, args.distro, entries, generated_at)
    packages = len({e["package"] for e in entries})
    print(f"{len(entries)} interfaces from {packages} packages -> {args.output}")
    print("Import it in ROS2 Diagrammer: Settings -> Interfaces -> Import interface database")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
