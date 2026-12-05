import { deepStrictEqual, strictEqual } from "node:assert/strict";
import {
  listUserReceiptPaths, MAX_RECEIPTS, type ReceiptBucket, RECEIPT_LIST_PAGE_SIZE, removeReceiptPaths,
} from "./receipt-storage.ts";

const userId = "70000000-0000-4000-8000-0000000000a1";

function fakeBucket(tree: Record<string, string[]>, options: {
  failListAt?: string;
  failRemoveBatches?: number[];
  throwRemoveBatches?: number[];
} = {}) {
  const removeCalls: string[][] = [];
  const listCalls: { path: string; offset: number }[] = [];
  const bucket: ReceiptBucket = {
    list(path, { limit, offset }) {
      listCalls.push({ path, offset });
      if (options.failListAt === path) return Promise.resolve({ data: null, error: new Error("falha") });
      const names = tree[path] ?? [];
      return Promise.resolve({ data: names.slice(offset, offset + limit).map((name) => ({ name })), error: null });
    },
    remove(paths) {
      const index = removeCalls.length;
      removeCalls.push(paths);
      if (options.throwRemoveBatches?.includes(index)) return Promise.reject(new Error("rede"));
      const failed = options.failRemoveBatches?.includes(index);
      return Promise.resolve({ error: failed ? new Error("falha") : null });
    },
  };
  return { bucket, removeCalls, listCalls };
}

Deno.test("lists every receipt path under the user's transaction folders", async () => {
  const { bucket } = fakeBucket({
    [userId]: ["tx-1", "tx-2"],
    [`${userId}/tx-1`]: ["a.pdf", "b.jpg"],
    [`${userId}/tx-2`]: ["c.png"],
  });
  deepStrictEqual(await listUserReceiptPaths(bucket, userId), {
    ok: true,
    paths: [`${userId}/tx-1/a.pdf`, `${userId}/tx-1/b.jpg`, `${userId}/tx-2/c.png`],
  });
});

Deno.test("returns an empty listing when the user has no receipts", async () => {
  const { bucket } = fakeBucket({});
  deepStrictEqual(await listUserReceiptPaths(bucket, userId), { ok: true, paths: [] });
});

Deno.test("pages through folders larger than one listing page", async () => {
  const files = Array.from({ length: RECEIPT_LIST_PAGE_SIZE + 3 }, (_, index) => `f-${index}.pdf`);
  const { bucket, listCalls } = fakeBucket({ [userId]: ["tx"], [`${userId}/tx`]: files });
  const listing = await listUserReceiptPaths(bucket, userId);
  strictEqual(listing.ok && listing.paths.length, RECEIPT_LIST_PAGE_SIZE + 3);
  deepStrictEqual(listCalls.filter((call) => call.path === `${userId}/tx`).map((call) => call.offset), [0, RECEIPT_LIST_PAGE_SIZE]);
});

Deno.test("reports a listing failure without returning partial paths", async () => {
  const { bucket } = fakeBucket({ [userId]: ["tx"], [`${userId}/tx`]: ["a.pdf"] }, { failListAt: `${userId}/tx` });
  deepStrictEqual(await listUserReceiptPaths(bucket, userId), { ok: false, reason: "list_failed" });
});

Deno.test("refuses listings above the safety limit", async () => {
  const folders = Array.from({ length: MAX_RECEIPTS + 1 }, (_, index) => `tx-${index}`);
  const { bucket } = fakeBucket({ [userId]: folders });
  deepStrictEqual(await listUserReceiptPaths(bucket, userId), { ok: false, reason: "too_many" });
});

Deno.test("removes receipts in batches of 100", async () => {
  const paths = Array.from({ length: 250 }, (_, index) => `${userId}/tx/${index}.pdf`);
  const { bucket, removeCalls } = fakeBucket({});
  deepStrictEqual(await removeReceiptPaths(bucket, paths), { removed: 250, pending: 0 });
  deepStrictEqual(removeCalls.map((batch) => batch.length), [100, 100, 50]);
});

Deno.test("keeps removing after a failed batch and reports pending receipts", async () => {
  const paths = Array.from({ length: 250 }, (_, index) => `${userId}/tx/${index}.pdf`);
  const { bucket, removeCalls } = fakeBucket({}, { failRemoveBatches: [0], throwRemoveBatches: [2] });
  deepStrictEqual(await removeReceiptPaths(bucket, paths), { removed: 100, pending: 150 });
  strictEqual(removeCalls.length, 3);
});

Deno.test("stops at the first failed batch when requested", async () => {
  const paths = Array.from({ length: 250 }, (_, index) => `${userId}/tx/${index}.pdf`);
  const { bucket, removeCalls } = fakeBucket({}, { failRemoveBatches: [1] });
  deepStrictEqual(await removeReceiptPaths(bucket, paths, { stopOnError: true }), { removed: 100, pending: 150 });
  strictEqual(removeCalls.length, 2);
});

Deno.test("does nothing when there are no receipts to remove", async () => {
  const { bucket, removeCalls } = fakeBucket({});
  deepStrictEqual(await removeReceiptPaths(bucket, []), { removed: 0, pending: 0 });
  strictEqual(removeCalls.length, 0);
});
