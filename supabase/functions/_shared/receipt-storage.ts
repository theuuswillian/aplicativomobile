// Enumeração e remoção dos comprovantes de um usuário no bucket privado
// "receipt-files". Os objetos ficam em `<user_id>/<transaction_id>/<arquivo>`.
// Compartilhado por excluir-conta e apagar-dados; recebe o bucket já criado
// com a service role para poder ser testado sem rede.

export const RECEIPT_BUCKET = "receipt-files";
export const RECEIPT_LIST_PAGE_SIZE = 500;
export const MAX_RECEIPTS = 10_000;
export const RECEIPT_REMOVE_BATCH_SIZE = 100;

export type ReceiptStorageItem = { name: string };

export type ReceiptBucket = {
  list(
    path: string,
    options: { limit: number; offset: number },
  ): Promise<{ data: ReceiptStorageItem[] | null; error: unknown }>;
  remove(paths: string[]): Promise<{ error: unknown }>;
};

export type ReceiptListing =
  | { ok: true; paths: string[] }
  | { ok: false; reason: "list_failed" | "too_many" };

async function listPaged(
  bucket: ReceiptBucket,
  path: string,
  onPage: (items: ReceiptStorageItem[]) => boolean,
): Promise<"done" | "list_failed" | "too_many"> {
  for (let offset = 0; offset <= MAX_RECEIPTS; offset += RECEIPT_LIST_PAGE_SIZE) {
    const { data, error } = await bucket.list(path, { limit: RECEIPT_LIST_PAGE_SIZE, offset });
    if (error) return "list_failed";
    if (!onPage(data ?? [])) return "too_many";
    if ((data?.length ?? 0) < RECEIPT_LIST_PAGE_SIZE) break;
  }
  return "done";
}

/**
 * Lista todos os caminhos de comprovantes do usuário. Recusa a operação acima
 * de MAX_RECEIPTS para nunca apagar registros sem conseguir apagar os arquivos.
 */
export async function listUserReceiptPaths(bucket: ReceiptBucket, userId: string): Promise<ReceiptListing> {
  const folders: string[] = [];
  const folderResult = await listPaged(bucket, userId, (items) => {
    folders.push(...items.map((item) => item.name));
    return folders.length <= MAX_RECEIPTS;
  });
  if (folderResult !== "done") return { ok: false, reason: folderResult };

  const paths: string[] = [];
  for (const folder of folders) {
    const fileResult = await listPaged(bucket, `${userId}/${folder}`, (items) => {
      paths.push(...items.map((item) => `${userId}/${folder}/${item.name}`));
      return paths.length <= MAX_RECEIPTS;
    });
    if (fileResult !== "done") return { ok: false, reason: fileResult };
  }
  return { ok: true, paths };
}

export type ReceiptRemoval = { removed: number; pending: number };

/**
 * Remove os caminhos em lotes. Com `stopOnError`, interrompe no primeiro lote
 * com falha; sem ele, tenta todos os lotes e informa quantos ficaram pendentes.
 */
export async function removeReceiptPaths(
  bucket: ReceiptBucket,
  paths: string[],
  options: { stopOnError?: boolean } = {},
): Promise<ReceiptRemoval> {
  let removed = 0;
  for (let offset = 0; offset < paths.length; offset += RECEIPT_REMOVE_BATCH_SIZE) {
    const batch = paths.slice(offset, offset + RECEIPT_REMOVE_BATCH_SIZE);
    let failed = false;
    try {
      const { error } = await bucket.remove(batch);
      failed = Boolean(error);
    } catch {
      failed = true;
    }
    if (!failed) {
      removed += batch.length;
    } else if (options.stopOnError) {
      break;
    }
  }
  return { removed, pending: paths.length - removed };
}
