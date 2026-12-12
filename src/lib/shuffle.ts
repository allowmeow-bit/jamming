import type { QueueItem } from '@/types/jamming';

/**
 * Simple deterministic PRNG (Mulberry32) seeded from a string so that
 * the server and every client in the room compute the exact same shuffle order.
 */
function hashSeed(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(a: number): () => number {
  return function () {
    let t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Returns the effective playback order of queue items.
 * When shuffle is disabled (or no seed), returns original order.
 * Original queue order is NEVER mutated.
 */
export function getEffectiveQueueOrder(
  queue: QueueItem[],
  shuffleEnabled: boolean,
  shuffleSeed: string | null
): QueueItem[] {
  if (!shuffleEnabled || !shuffleSeed || queue.length <= 1) {
    return queue;
  }

  const copy = [...queue];
  const rand = mulberry32(hashSeed(shuffleSeed));

  // Fisher-Yates deterministic shuffle
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }

  return copy;
}
