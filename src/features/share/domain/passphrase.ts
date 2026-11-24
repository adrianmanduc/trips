/**
 * Words for suggested share-link passwords: short, common, unambiguous when
 * read aloud, lowercase ASCII. 128 words, so each adds 7 bits.
 */
const WORDS = [
  "acorn", "alpine", "amber", "anchor", "apple", "arch", "aspen", "atlas", "autumn", "badger",
  "bamboo", "basil", "bay", "beach", "berry", "birch", "bison", "blossom", "boat", "breeze",
  "brook", "cabin", "cactus", "camel", "canoe", "canyon", "cedar", "cherry", "cliff", "clover",
  "coast", "comet", "coral", "cove", "crane", "creek", "dawn", "delta", "desert", "dolphin",
  "dune", "eagle", "ember", "falcon", "fern", "ferry", "fjord", "forest", "fox", "garden",
  "geyser", "ginger", "glacier", "glade", "harbour", "hazel", "heron", "hill", "island", "ivy",
  "jade", "kayak", "kelp", "kiwi", "lagoon", "lake", "lantern", "lemon", "lily", "lime",
  "lotus", "maple", "meadow", "mango", "marble", "meteor", "mint", "moss", "nectar", "oak",
  "ocean", "olive", "orchid", "otter", "palm", "panda", "pebble", "pepper", "pine", "plum",
  "puffin", "quail", "raven", "reef", "ridge", "river", "robin", "saffron", "sage", "sail",
  "salmon", "sand", "shell", "sierra", "summit", "sunset", "swan", "tide", "tiger", "trail",
  "tulip", "tundra", "valley", "velvet", "violet", "walnut", "wave", "willow", "wren", "yacht",
  "zebra", "orbit", "pilot", "compass", "lighthouse", "harvest", "spruce", "thistle",
] as const;

/** A random integer in [0, max) from the platform's secure random source, without modulo bias. */
function randomBelow(max: number): number {
  const limit = Math.floor(0x1_0000_0000 / max) * max;
  const buffer = new Uint32Array(1);

  for (;;) {
    globalThis.crypto.getRandomValues(buffer);

    if (buffer[0] < limit) {
      return buffer[0] % max;
    }
  }
}

/**
 * A readable suggested password, e.g. "kiwi-harbour-sunset-fern-42": four
 * words and a number (about 35 bits). Unlocking is throttled and the hash is
 * argon2id, so this resists guessing while staying easy to read out or type.
 */
export function suggestPassphrase(): string {
  const words = Array.from({ length: 4 }, () => WORDS[randomBelow(WORDS.length)]);

  return [...words, String(10 + randomBelow(90))].join("-");
}

export const PASSPHRASE_WORD_COUNT = WORDS.length;
