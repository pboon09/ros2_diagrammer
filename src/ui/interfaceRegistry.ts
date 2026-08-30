import Fuse from "fuse.js";
import { db, type StoredLocalInterface } from "../store/db.js";

export interface InterfaceEntry {
  package: string;
  kind: "msg" | "srv" | "action";
  name: string;
  definition: string;
  /** True when the entry came from the user's own workspace export. */
  local: boolean;
  /** Set when a local entry shadows a bundled one whose text differs (V17). */
  divergesFromBundled?: boolean;
}

export interface InterfaceDatabase {
  distro: string;
  generatedAt: string;
  sourceHash: string;
  entries: InterfaceEntry[];
  byKey: Map<string, InterfaceEntry>;
  bundledByKey: Map<string, InterfaceEntry>;
  fuse: Fuse<InterfaceEntry>;
}

export const entryKey = (e: Pick<InterfaceEntry, "package" | "kind" | "name">) =>
  `${e.package}/${e.kind}/${e.name}`;

let cache: InterfaceDatabase | null = null;

const buildFuse = (entries: InterfaceEntry[]) =>
  new Fuse(entries, {
    keys: [
      { name: "name", weight: 0.6 },
      { name: "package", weight: 0.3 },
      { name: "kind", weight: 0.1 },
    ],
    threshold: 0.35,
    ignoreLocation: true,
  });

function assemble(
  bundled: InterfaceEntry[],
  local: StoredLocalInterface[],
  meta: { distro: string; generatedAt: string; sourceHash: string },
): InterfaceDatabase {
  const bundledByKey = new Map(bundled.map((e) => [entryKey(e), e]));
  const byKey = new Map(bundledByKey);

  for (const row of local) {
    const entry: InterfaceEntry = {
      package: row.package,
      kind: row.kind,
      name: row.name,
      definition: row.definition,
      local: true,
    };
    const shadowed = bundledByKey.get(row.key);
    // V17: a local copy whose text differs is usually a fork or a stale build.
    if (shadowed && shadowed.definition.trim() !== row.definition.trim()) {
      entry.divergesFromBundled = true;
    }
    byKey.set(row.key, entry);
  }

  const entries = [...byKey.values()].sort((a, b) =>
    entryKey(a) < entryKey(b) ? -1 : 1,
  );
  return { ...meta, entries, byKey, bundledByKey, fuse: buildFuse(entries) };
}

export async function loadInterfaceDatabase(force = false): Promise<InterfaceDatabase> {
  if (cache && !force) return cache;
  const raw = (await import("../data/interfaces.jazzy.json")).default as {
    distro: string;
    generatedAt: string;
    sourceHash: string;
    entries: Omit<InterfaceEntry, "local">[];
  };
  const bundled: InterfaceEntry[] = raw.entries.map((e) => ({ ...e, local: false }));
  const local = await db.localInterfaces.toArray();
  cache = assemble(bundled, local, {
    distro: raw.distro,
    generatedAt: raw.generatedAt,
    sourceHash: raw.sourceHash,
  });
  return cache;
}

export interface ImportSummary {
  imported: number;
  shadowing: number;
  diverging: number;
  packages: string[];
  byKind: { msg: number; srv: number; action: number };
  /** Packages holding at least one type that shadows a bundled one. */
  shadowedPackages: string[];
}

/** Ingests the output of tools/export-my-interfaces.py. */
export async function importLocalDatabase(json: string): Promise<ImportSummary> {
  const parsed = JSON.parse(json) as {
    entries?: { package: string; kind: string; name: string; definition: string }[];
    distro?: string;
  };
  if (!Array.isArray(parsed.entries)) {
    throw new Error("That file has no `entries` array. Use tools/export-my-interfaces.py.");
  }
  const current = await loadInterfaceDatabase();
  const rows: StoredLocalInterface[] = [];
  let shadowing = 0;
  let diverging = 0;
  const packages = new Set<string>();
  const shadowedPackages = new Set<string>();
  const byKind = { msg: 0, srv: 0, action: 0 };

  for (const raw of parsed.entries) {
    if (raw.kind !== "msg" && raw.kind !== "srv" && raw.kind !== "action") continue;
    const key = `${raw.package}/${raw.kind}/${raw.name}`;
    const bundled = current.bundledByKey.get(key);
    packages.add(raw.package);
    byKind[raw.kind] += 1;
    if (bundled) {
      shadowing += 1;
      shadowedPackages.add(raw.package);
      if (bundled.definition.trim() !== raw.definition.trim()) diverging += 1;
    }
    rows.push({
      key,
      package: raw.package,
      kind: raw.kind,
      name: raw.name,
      definition: raw.definition,
      sourceLabel: parsed.distro ?? "workspace",
    });
  }

  await db.localInterfaces.bulkPut(rows);
  await loadInterfaceDatabase(true);
  return {
    imported: rows.length,
    shadowing,
    diverging,
    packages: [...packages].sort(),
    byKind,
    shadowedPackages: [...shadowedPackages].sort(),
  };
}

export interface FolderScan {
  packages: {
    name: string;
    entries: { package: string; kind: "msg" | "srv" | "action"; name: string; definition: string }[];
  }[];
}

const KIND_OF: Record<string, "msg" | "srv" | "action"> = {
  msg: "msg",
  srv: "srv",
  action: "action",
};

/** `<pkg>/msg/Foo.msg` — the directory above the file names its kind. */
function classify(path: string): { kind: "msg" | "srv" | "action"; name: string } | null {
  const parts = path.split("/");
  const file = parts.pop() ?? "";
  const folder = parts.pop() ?? "";
  const dot = file.lastIndexOf(".");
  if (dot < 0) return null;
  const suffix = file.slice(dot + 1);
  const kind = KIND_OF[suffix];
  if (!kind || folder !== suffix) return null;
  return { kind, name: file.slice(0, dot) };
}

const packageNameFrom = (xml: string): string | null =>
  /<name>\s*([^<\s]+)\s*<\/name>/.exec(xml)?.[1] ?? null;

/**
 * Turns a dropped folder into packages. A package.xml names its package, and
 * every msg/srv/action file beneath that directory belongs to it, so several
 * packages in one drop all register.
 */
export async function scanPackageFolder(
  files: { path: string; read: () => Promise<string> }[],
): Promise<FolderScan> {
  const roots: { dir: string; name: string }[] = [];
  for (const file of files) {
    if (!file.path.endsWith("package.xml")) continue;
    const name = packageNameFrom(await file.read());
    if (name) roots.push({ dir: file.path.slice(0, -"package.xml".length), name });
  }
  // Deepest first, so a nested package claims its own files.
  roots.sort((a, b) => b.dir.length - a.dir.length);

  const byPackage = new Map<string, FolderScan["packages"][number]>();
  for (const file of files) {
    const root = roots.find((r) => file.path.startsWith(r.dir));
    if (!root) continue;
    const classified = classify(file.path);
    if (!classified) continue;
    let bucket = byPackage.get(root.name);
    if (!bucket) byPackage.set(root.name, (bucket = { name: root.name, entries: [] }));
    bucket.entries.push({
      package: root.name,
      kind: classified.kind,
      name: classified.name,
      definition: await file.read(),
    });
  }
  for (const root of roots) {
    if (!byPackage.has(root.name)) byPackage.set(root.name, { name: root.name, entries: [] });
  }
  return { packages: [...byPackage.values()].sort((a, b) => (a.name < b.name ? -1 : 1)) };
}

/** Commits a scan, reusing the JSON path so the reporting is identical. */
export function importScannedFolder(scan: FolderScan): Promise<ImportSummary> {
  return importLocalDatabase(
    JSON.stringify({ entries: scan.packages.flatMap((p) => p.entries), distro: "folder" }),
  );
}

/** What deleting a local package would cost, so the user can be told first. */
export function localPackageImpact(
  database: InterfaceDatabase,
  doc: { endpoints: { interface: string }[] },
  pkg: string,
) {
  const entries = database.entries.filter((e) => e.local && e.package === pkg);
  const keys = new Set(entries.map((e) => entryKey(e)));
  const usedBy = doc.endpoints.filter((endpoint) => keys.has(endpoint.interface)).length;
  return { entries: entries.length, usedBy };
}

/**
 * Removes every locally imported entry of one package. Endpoints keep their
 * type string, so they degrade to "unknown interface" rather than breaking the
 * document; a bundled type of the same name reappears underneath.
 */
export async function removeLocalPackage(pkg: string): Promise<number> {
  const rows = await db.localInterfaces.where("package").equals(pkg).toArray();
  await db.localInterfaces.bulkDelete(rows.map((row) => row.key));
  await loadInterfaceDatabase(true);
  return rows.length;
}

/**
 * One type, typed in by hand, for a user with no workspace to export from. It
 * lands in the same table an import writes to, so it is searchable at once.
 */
export async function addLocalInterface(entry: {
  package: string;
  kind: "msg" | "srv" | "action";
  name: string;
  definition: string;
}): Promise<string> {
  const key = `${entry.package}/${entry.kind}/${entry.name}`;
  await db.localInterfaces.put({ ...entry, key, sourceLabel: "hand-written" });
  await loadInterfaceDatabase(true);
  return key;
}

export const KIND_FOR_ROLE = {
  publisher: "msg",
  subscriber: "msg",
  serviceServer: "srv",
  serviceClient: "srv",
  actionServer: "action",
  actionClient: "action",
} as const;

export const typeString = (e: InterfaceEntry) => `${e.package}/${e.kind}/${e.name}`;

export function searchInterfaces(
  database: InterfaceDatabase,
  query: string,
  kind: "msg" | "srv" | "action",
  enabledPackages: string[],
  limit = 60,
): InterfaceEntry[] {
  const allowed = new Set(enabledPackages);
  const inScope = (e: InterfaceEntry) =>
    e.kind === kind && (allowed.size === 0 || allowed.has(e.package) || e.local);
  if (!query.trim()) return database.entries.filter(inScope).slice(0, limit);
  const term = query.trim().toLowerCase();
  // Fuse ranks well but its fuzziness lets "Statistic" answer "Twist", so the
  // hit has to actually contain what was typed.
  const contains = (e: InterfaceEntry) => entryKey(e).toLowerCase().includes(term);
  return database.fuse
    .search(query)
    .map((hit) => hit.item)
    .filter((e) => inScope(e) && contains(e))
    .slice(0, limit);
}
