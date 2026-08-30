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

  for (const raw of parsed.entries) {
    if (raw.kind !== "msg" && raw.kind !== "srv" && raw.kind !== "action") continue;
    const key = `${raw.package}/${raw.kind}/${raw.name}`;
    const bundled = current.bundledByKey.get(key);
    if (bundled) {
      shadowing += 1;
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
  return { imported: rows.length, shadowing, diverging };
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
