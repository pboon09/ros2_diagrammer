# v1 capability checklist

Tick an item only after walking it in the running app (`npm run dev`).

- [ ] Create three packages, one with `kind: "interface"`
- [ ] Create six nodes with executable, node name, and language set
- [ ] Add endpoints across all six roles, every type chosen from the picker — none typed by hand
- [ ] Set a namespace on a package, override it on a node, and watch canvas labels change with the resolved/relative toggle
- [ ] Auto-connect draws every edge with no manual dragging, including one-publisher-to-three-subscribers fan-out
- [ ] Restyle one edge to `step` with a waypoint, then add a new node — the restyled edge does not move
- [ ] Add a device with an uploaded image, a file box, an image, text, and a frame, then draw a labelled physical connection
- [ ] Import a database from `export-my-interfaces.py` — shadowing types show a `local` badge
- [ ] Export JSON, refresh, reimport, then merge the same file — duplicates are suffixed `_2`
- [ ] Export PNG at 2×, selection-only, and read it at print size
- [ ] Close the tab with unsaved work and get the browser warning

## Automated checks

| Check | Command | Last result |
|---|---|---|
| Types | `npx tsc --noEmit` | clean |
| Production build | `npx vite build` | built, 245.75 kB gzip app + 67.51 kB gzip interface chunk |
| Interface DB rebuild is a no-op | `python3 tools/build-interface-db.py --distro jazzy --check` | sourceHash unchanged |

## Notes

- The interface database ships 467 interfaces from 44 packages, 66.2 KB gzipped, built from a
  local Jazzy install. `nav2_msgs`, `moveit_msgs` and `gazebo_msgs` are not installed locally,
  so the CI-built database will be larger.
- Devices, files and image annotations are in v1 so the Carver reference can be reproduced whole.
- Package collapse (FR-3.4) is deferred to v1.1.
