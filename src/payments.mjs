const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export async function processPayments(payments) {
  const completed = [];
  await Promise.all(
    payments.map(async (payment) => {
      await sleep(Math.random() * 20);
      completed.push({ id: payment.id, status: "processed" });
    })
  );
  return completed;
}

export async function searchItems(terms) {
  await sleep(Math.random() * 12);
  return terms.map((term) => ({ term, score: term.length }));
}

export async function withTimeout(promise, ms) {
  return Promise.race([
    promise,
    sleep(ms).then(() => {
      throw new Error(`timed out after ${ms}ms`);
    })
  ]);
}

export function unreliableRemote(call) {
  return Math.random() < 0.5 ? Promise.resolve({ ok: true }) : Promise.reject(new Error("upstream 503"));
}

export function randomInt(max) {
  return Math.floor(Math.random() * max);
}

const session = { items: [] };
export const store = {
  reset: () => {
    session.items = [];
  },
  add: (item) => {
    session.items.push(item);
  },
  count: () => session.items.length
};

export function debounce(fn, waitMs) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), waitMs);
  };
}

export const math = {
  add: (a, b) => a + b,
  mul: (a, b) => a * b
};

export function slugify(text) {
  return text.toLowerCase().trim().replace(/\s+/g, "-");
}

export function isPalindrome(text) {
  const clean = text.toLowerCase().replace(/[^a-z0-9]/g, "");
  return clean === [...clean].reverse().join("");
}
