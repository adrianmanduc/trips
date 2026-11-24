/**
 * The fields of an update change: only what differs between the record as
 * loaded and as edited. A field that was set and is now empty (undefined,
 * null, "" or []) becomes `null`, which the change set reads as "clear it".
 * Arrays and objects compare by value (JSON), so reordering a list counts.
 */
export function diffFields<T extends Record<string, unknown>>(before: T, after: T): Partial<Record<keyof T, unknown>> {
  const changed: Partial<Record<keyof T, unknown>> = {};

  for (const key of Object.keys(after) as (keyof T)[]) {
    const was = normalize(before[key]);
    const now = normalize(after[key]);

    if (JSON.stringify(was) !== JSON.stringify(now)) {
      changed[key] = now === undefined ? null : now;
    }
  }

  return changed;
}

/** Empty values are all "not set"; text is trimmed. */
export function normalize(value: unknown): unknown {
  if (value === null || value === undefined || value === "") {
    return undefined;
  }

  if (Array.isArray(value) && value.length === 0) {
    return undefined;
  }

  return typeof value === "string" ? value.trim() || undefined : value;
}

/** True when the edit changes nothing worth saving. */
export function isUnchanged<T extends Record<string, unknown>>(before: T, after: T): boolean {
  return Object.keys(diffFields(before, after)).length === 0;
}
