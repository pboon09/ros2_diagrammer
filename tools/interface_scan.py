"""Shared scan logic: read .msg/.srv/.action straight off disk.

Deliberately never calls `ros2 interface list` — that needs a sourced
environment and a running daemon, so its output depends on what happens to be
overlaid and cannot be reproduced in CI.
"""

from __future__ import annotations

import hashlib
import json
from pathlib import Path

KINDS = (("msg", ".msg"), ("srv", ".srv"), ("action", ".action"))


def scan_share(share_root: Path) -> list[dict]:
    entries: list[dict] = []
    if not share_root.is_dir():
        return entries
    for package_dir in sorted(share_root.iterdir()):
        if not package_dir.is_dir():
            continue
        for kind, suffix in KINDS:
            for path in sorted((package_dir / kind).glob(f"*{suffix}")):
                entries.append(
                    {
                        "package": package_dir.name,
                        "kind": kind,
                        "name": path.stem,
                        "definition": path.read_text(encoding="utf-8", errors="replace"),
                    }
                )
    return entries


def deduplicate(entries: list[dict]) -> list[dict]:
    """First writer wins, so an overlay earlier in the path list shadows the base."""
    seen: dict[tuple[str, str, str], dict] = {}
    for entry in entries:
        key = (entry["package"], entry["kind"], entry["name"])
        seen.setdefault(key, entry)
    return [seen[key] for key in sorted(seen)]


def source_hash(entries: list[dict]) -> str:
    """Covers entries only, so a rebuild with no content change produces no diff."""
    payload = json.dumps(entries, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()


def write_db(path: Path, distro: str, ros_version_stamp: str, entries: list[dict], generated_at: str) -> str:
    digest = source_hash(entries)
    document = {
        "distro": distro,
        "rosVersionStamp": ros_version_stamp,
        "generatedAt": generated_at,
        "sourceHash": digest,
        "entries": entries,
    }
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(document, indent=2, sort_keys=False) + "\n", encoding="utf-8")
    return digest
