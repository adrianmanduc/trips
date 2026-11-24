import "server-only";

import { hash, verify } from "@node-rs/argon2";

// Argon2id (the library default) with OWASP's minimum: 19 MiB, 2 passes, 1 lane.
const OPTIONS = { memoryCost: 19_456, parallelism: 1, timeCost: 2 } as const;

/** A PHC-format argon2id hash of a share link password. */
export function hashSharePassword(password: string): Promise<string> {
  return hash(password, OPTIONS);
}

/** Whether `password` matches `passwordHash`; a malformed hash never matches. */
export async function verifySharePassword(passwordHash: string, password: string): Promise<boolean> {
  try {
    return await verify(passwordHash, password);
  } catch {
    return false;
  }
}
