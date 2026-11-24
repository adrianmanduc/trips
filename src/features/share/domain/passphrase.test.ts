import { describe, expect, it } from "vitest";

import { SHARE_PASSWORD_LIMITS } from "../schema/requests";

import { PASSPHRASE_WORD_COUNT, suggestPassphrase } from "./passphrase";

describe("suggestPassphrase", () => {
  it("suggests four lowercase words and a two-digit number, long enough for a share link", () => {
    for (let index = 0; index < 50; index += 1) {
      const passphrase = suggestPassphrase();

      expect(passphrase).toMatch(/^(?:[a-z]+-){4}\d{2}$/);
      expect(passphrase.length).toBeGreaterThanOrEqual(SHARE_PASSWORD_LIMITS.min);
      expect(passphrase.length).toBeLessThanOrEqual(SHARE_PASSWORD_LIMITS.max);
    }
  });

  it("draws from 128 distinct words and rarely repeats", () => {
    expect(PASSPHRASE_WORD_COUNT).toBe(128);
    expect(new Set(Array.from({ length: 50 }, suggestPassphrase)).size).toBe(50);
  });
});
