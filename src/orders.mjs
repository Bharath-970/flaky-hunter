import { randomInt, unreliableRemote } from "./payments.mjs";

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Tells every channel about an order. Resolves to the channels in the order they answered. */
export async function notifyAll(channels) {
  const answered = [];
  await Promise.all(
    channels.map(async (channel) => {
      await pause(randomInt(15));
      answered.push(channel);
    })
  );
  return answered;
}

/** A cache whose entries expire after ttlMs. */
export function createCache(ttlMs) {
  const entries = new Map();
  return {
    set: (key, value) => {
      entries.set(key, { value, expiresAt: performance.now() + ttlMs });
    },
    get: (key) => {
      const entry = entries.get(key);
      return entry && performance.now() < entry.expiresAt ? entry.value : undefined;
    }
  };
}

/** Looks up a price. The pricing service takes a different time on every call. */
export async function fetchPrice(sku) {
  await pause(randomInt(40));
  return { sku, cents: sku.length * 100 };
}

const redeemed = new Set();
export const coupons = {
  reset: () => {
    redeemed.clear();
  },
  redeem: (code) => {
    if (redeemed.has(code)) return false;
    redeemed.add(code);
    return true;
  }
};

/** Draws raffle winners by index. */
export function drawWinners(entrants, count) {
  return Array.from({ length: count }, () => entrants[randomInt(entrants.length)]);
}

/** Reserves stock. Tries a second time when the warehouse does not answer. */
export async function reserveStock(sku) {
  for (let attempt = 1; ; attempt++) {
    try {
      await unreliableRemote(sku);
      return { sku, reserved: true };
    } catch (error) {
      if (attempt === 2) throw error;
    }
  }
}
