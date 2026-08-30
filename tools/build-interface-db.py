#!/usr/bin/env python3
"""Build the bundled interface database for one distro.

Run inside a distro container:
    docker run --rm -v "$PWD:/w" -w /w ros:jazzy-ros-core \
        python3 tools/build-interface-db.py --distro jazzy
"""

from __future__ import annotations

import argparse
import datetime as dt
import json
from pathlib import Path

from interface_scan import deduplicate, scan_share, source_hash, write_db


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--distro", default="jazzy")
    parser.add_argument("--share", default=None, help="override /opt/ros/<distro>/share")
    parser.add_argument("--output", default=None)
    parser.add_argument(
        "--check",
        action="store_true",
        help="exit 1 when the existing file's sourceHash differs; writes nothing",
    )
    args = parser.parse_args()

    share = Path(args.share or f"/opt/ros/{args.distro}/share")
    output = Path(args.output or f"src/data/interfaces.{args.distro}.json")

    entries = deduplicate(scan_share(share))
    if not entries:
        print(f"no interface files found under {share}")
        return 1

    digest = source_hash(entries)
    if args.check:
        if not output.exists():
            print(f"{output} missing")
            return 1
        existing = json.loads(output.read_text(encoding="utf-8")).get("sourceHash")
        if existing != digest:
            print(f"sourceHash changed: {existing} -> {digest}")
            return 1
        print("sourceHash unchanged")
        return 0

    generated_at = dt.datetime.now(dt.timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")
    if output.exists():
        previous = json.loads(output.read_text(encoding="utf-8"))
        if previous.get("sourceHash") == digest:
            # Keep the old timestamp, otherwise every scheduled rebuild produces
            # a diff and the CI job opens a pull request with no content change.
            generated_at = previous.get("generatedAt", generated_at)
    write_db(output, args.distro, args.distro, entries, generated_at)

    packages = len({e["package"] for e in entries})
    print(f"{len(entries)} interfaces from {packages} packages -> {output}")
    print(f"sourceHash {digest}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
