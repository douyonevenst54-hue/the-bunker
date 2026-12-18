import { createHash } from "node:crypto";

// Keys whose string values are identifiers, symbols or links, never player-facing text.
const SKIP = new Set(["id", "e", "b", "key", "kind", "emoji", "next", "ok", "unsafe", "outcome", "sources"]);

export interface TextField { path: string; value: string }

/** Every editable player-facing string in a piece of content, with its dotted path. */
export function textFields(obj: unknown, prefix = ""): TextField[] {
  const out: TextField[] = [];
  const walk = (v: unknown, path: string, key: string) => {
    if (SKIP.has(key)) return;
    if (key === "room" && /^events\.\d+\.room$/.test(path)) return; // scenario event → room id link
    if (typeof v === "string") out.push({ path, value: v });
    else if (Array.isArray(v)) v.forEach((x, i) => walk(x, path ? `${path}.${i}` : String(i), key));
    else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) walk(x, path ? `${path}.${k}` : k, k);
  };
  walk(obj, prefix, "");
  return out;
}

export function getByPath(obj: unknown, path: string): unknown {
  return path.split(".").reduce<unknown>((o, k) => (o && typeof o === "object" ? (o as Record<string, unknown>)[k] : undefined), obj);
}

function setByPath(obj: unknown, path: string, value: string) {
  const keys = path.split(".");
  const last = keys.pop()!;
  const parent = keys.reduce<unknown>((o, k) => (o as Record<string, unknown>)[k], obj) as Record<string, unknown>;
  parent[last] = value;
}


export function contentVersion(value: unknown): string {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex");
}
export type Revision = { id: string; path: string; oldValue: string; newValue: string; baseVersion: string | null };
/** Ordered approved edits are candidates only. Legacy, stale and conflicting rows never override source. */
export function buildCandidate<T extends object>(base: T, revisions: Revision[]) {
  const version = contentVersion(base);
  const allowed = new Set(textFields(base).map(f => f.path));
  const content = structuredClone(base);
  const skipped: string[] = [];
  for (const r of revisions) {
    if (r.baseVersion !== version || !allowed.has(r.path) ||
        getByPath(content,r.path) !== r.oldValue || !r.newValue.trim() || r.newValue.length > 2000) {
      skipped.push(r.id); continue;
    }
    setByPath(content,r.path,r.newValue);
  }
  return { content, version: contentVersion(content), skipped };
}
