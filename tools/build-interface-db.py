#!/usr/bin/env python3
"""Build the bundled interface database for one distro, straight from rosdistro.

No Docker, no apt, no `ros2` CLI. The distribution manifest names every released
repository; each one's source archive is fetched from codeload and read in
memory.

    python3 tools/build-interface-db.py --distro jazzy
    python3 tools/build-interface-db.py --distro jazzy --all
    python3 tools/build-interface-db.py --distro jazzy --list-repos
"""

from __future__ import annotations

import argparse
import concurrent.futures
import datetime as dt
import io
import json
import sys
import tarfile
import urllib.error
import urllib.request
import xml.etree.ElementTree as ElementTree
from pathlib import PurePosixPath

import yaml

from interface_scan import deduplicate, source_hash, write_db

DISTRIBUTION_URL = (
    "https://raw.githubusercontent.com/ros/rosdistro/master/{distro}/distribution.yaml"
)
INTERFACE_SUFFIXES = ("_msgs", "_interfaces", "_srvs")
KIND_BY_SUFFIX = {".msg": "msg", ".srv": "srv", ".action": "action"}
USER_AGENT = "ros2-diagrammer-interface-db"

# Repositories a ROS 2 beginner actually meets. Autoware alone would add several
# hundred types that only make a picker slower.
DEFAULT_ALLOWLIST = {
    "ackermann_msgs",
    "actuator_msgs",
    "audio_common",
    "common_interfaces",
    "control_msgs",
    "delphi_esr",
    "diagnostics",
    "gps_umd",
    "geometry2",
    "grasping_msgs",
    "image_transport_plugins",
    "map_msgs",
    "mavros",
    "micro_ros_msgs",
    "moveit_msgs",
    "nav2_msgs",
    "navigation2",
    "novatel_gps_driver",
    "octomap_msgs",
    "pcl_msgs",
    "px4_msgs",
    "radar_msgs",
    "rcl_interfaces",
    "realsense2_camera",
    "ros_gz",
    "ros_gz_interfaces",
    "rosbag2",
    "rosbridge_suite",
    "rmw_dds_common",
    "sensor_msgs",
    "slam_toolbox",
    "tf2_msgs",
    "unique_identifier_msgs",
    "velodyne",
    "vision_msgs",
    "vision_opencv",
    "visualization_msgs",
}


def fetch(url: str, timeout: int = 60) -> bytes:
    request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(request, timeout=timeout) as response:
        return response.read()


def load_distribution(distro: str) -> dict:
    return yaml.safe_load(fetch(DISTRIBUTION_URL.format(distro=distro)).decode("utf-8"))


def interface_repositories(distribution: dict) -> list[dict]:
    """Repos releasing at least one *_msgs / *_interfaces / *_srvs package.

    A repository name is not its package name — nav2_msgs ships from
    navigation2, geometry_msgs from common_interfaces — so the release package
    list is what decides, and the repo name is only a fallback.
    """
    selected = []
    for name, repo in (distribution.get("repositories") or {}).items():
        release = repo.get("release") or {}
        packages = release.get("packages") or [name]
        if not any(p.endswith(INTERFACE_SUFFIXES) for p in packages):
            continue
        source = repo.get("source") or {}
        selected.append(
            {
                "name": name,
                "packages": packages,
                "url": source.get("url", ""),
                "version": source.get("version", ""),
            }
        )
    return sorted(selected, key=lambda r: r["name"])


def archive_url(repo: dict) -> str | None:
    url = repo["url"]
    version = repo["version"]
    if not url or not version:
        return None
    if "github.com" not in url:
        return None
    path = url.split("github.com", 1)[1].lstrip(":/")
    if path.endswith(".git"):
        path = path[:-4]
    owner_repo = "/".join(path.split("/")[:2])
    if owner_repo.count("/") != 1:
        return None
    return f"https://codeload.github.com/{owner_repo}/tar.gz/refs/heads/{version}"


def package_name(package_xml: bytes, fallback: str) -> str:
    try:
        root = ElementTree.fromstring(package_xml)
    except ElementTree.ParseError:
        return fallback
    name = root.findtext("name")
    return name.strip() if name and name.strip() else fallback


def read_repository(repo: dict) -> tuple[str, list[dict], str | None]:
    """Returns (repo name, entries, warning)."""
    url = archive_url(repo)
    if url is None:
        return repo["name"], [], f"{repo['name']}: no GitHub source ({repo['url'] or 'none'})"
    try:
        blob = fetch(url)
    except (urllib.error.URLError, urllib.error.HTTPError, TimeoutError) as error:
        return repo["name"], [], f"{repo['name']}: fetch failed ({error})"

    entries: list[dict] = []
    try:
        with tarfile.open(fileobj=io.BytesIO(blob), mode="r:gz") as archive:
            members = archive.getmembers()
            manifests: dict[str, str] = {}
            for member in members:
                path = PurePosixPath(member.name)
                if member.isfile() and path.name == "package.xml":
                    data = archive.extractfile(member)
                    if data is None:
                        continue
                    parent = str(path.parent)
                    manifests[parent] = package_name(data.read(), path.parent.name)

            for member in members:
                if not member.isfile():
                    continue
                path = PurePosixPath(member.name)
                kind = KIND_BY_SUFFIX.get(path.suffix)
                if kind is None or path.parent.name != kind:
                    continue
                # Nearest ancestor holding a package.xml — one repository
                # routinely contains several packages.
                owner = None
                probe = path.parent.parent
                while True:
                    candidate = manifests.get(str(probe))
                    if candidate is not None:
                        owner = candidate
                        break
                    if probe.parent == probe:
                        break
                    probe = probe.parent
                if owner is None:
                    continue
                data = archive.extractfile(member)
                if data is None:
                    continue
                entries.append(
                    {
                        "package": owner,
                        "kind": kind,
                        "name": path.stem,
                        "definition": data.read().decode("utf-8", errors="replace"),
                    }
                )
    except tarfile.TarError as error:
        return repo["name"], [], f"{repo['name']}: bad archive ({error})"

    return repo["name"], entries, None


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--distro", default="jazzy")
    parser.add_argument("--output", default=None)
    parser.add_argument("--all", action="store_true", help="every interface repo, not the allowlist")
    parser.add_argument("--list-repos", action="store_true", help="print candidates and exit")
    parser.add_argument("--jobs", type=int, default=8)
    parser.add_argument(
        "--check",
        action="store_true",
        help="exit 1 when the existing file's sourceHash differs; writes nothing",
    )
    args = parser.parse_args()

    output = args.output or f"src/data/interfaces.{args.distro}.json"
    from pathlib import Path

    output_path = Path(output)

    candidates = interface_repositories(load_distribution(args.distro))
    if not args.all:
        candidates = [r for r in candidates if r["name"] in DEFAULT_ALLOWLIST]

    if args.list_repos:
        for repo in candidates:
            print(f"{repo['name']}\t{repo['version']}\t{repo['url']}")
        print(f"{len(candidates)} repositories", file=sys.stderr)
        return 0

    entries: list[dict] = []
    warnings: list[str] = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=args.jobs) as pool:
        for name, found, warning in pool.map(read_repository, candidates):
            if warning:
                warnings.append(warning)
                continue
            print(f"{name}: {len(found)}", file=sys.stderr)
            entries.extend(found)

    for warning in warnings:
        print(f"warning: {warning}", file=sys.stderr)

    entries = deduplicate(entries)
    if not entries:
        print("no interface files found", file=sys.stderr)
        return 1

    digest = source_hash(entries)
    if args.check:
        if not output_path.exists():
            print(f"{output_path} missing")
            return 1
        existing = json.loads(output_path.read_text(encoding="utf-8")).get("sourceHash")
        if existing != digest:
            print(f"sourceHash changed: {existing} -> {digest}")
            return 1
        print("sourceHash unchanged")
        return 0

    generated_at = (
        dt.datetime.now(dt.timezone.utc)
        .replace(microsecond=0)
        .isoformat()
        .replace("+00:00", "Z")
    )
    if output_path.exists():
        previous = json.loads(output_path.read_text(encoding="utf-8"))
        if previous.get("sourceHash") == digest:
            # Keep the old timestamp, otherwise every scheduled rebuild produces
            # a diff and the CI job opens a pull request with no content change.
            generated_at = previous.get("generatedAt", generated_at)

    write_db(output_path, args.distro, args.distro, entries, generated_at)
    packages = sorted({e["package"] for e in entries})
    print(f"{len(entries)} interfaces from {len(packages)} packages -> {output_path}")
    print(f"sourceHash {digest}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
