const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/**
 * A draft rebased onto the latest record: the fields the person changed
 * (edited ≠ base, where base is what the sheet opened with) keep their input;
 * every other field takes the latest value. So saving after someone else
 * changed the record sends only this person's edits, and never writes stale
 * values back over the other person's.
 */
export function rebaseValues<T>(base: T, edited: T, latest: T): T {
  if (!isRecord(base) || !isRecord(edited) || !isRecord(latest)) {
    return rebaseValue(base, edited, latest);
  }

  const next: Record<string, unknown> = { ...latest };

  for (const key of Object.keys(edited)) {
    if (!same(edited[key], base[key])) {
      next[key] = edited[key];
    }
  }

  return next as T;
}

/** One value: the edit when the person changed it, else the latest. */
export function rebaseValue<T>(base: T, edited: T, latest: T): T {
  return same(edited, base) ? latest : edited;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
