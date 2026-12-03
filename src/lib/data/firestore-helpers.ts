import { getAdminDb } from "@/lib/firebase/admin";

function chunkArray<T>(items: readonly T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

/**
 * Fetches specific Firestore documents by ID via batched `db.getAll()`,
 * avoiding full collection scans and duplicate reads.
 */
export async function fetchDocsByIds<T>(
  collectionName: string,
  ids: readonly string[],
  options?: { omitId?: boolean },
): Promise<T[]> {
  const uniqueIds = Array.from(new Set(ids.filter((id) => Boolean(id?.trim()))));
  if (uniqueIds.length === 0) {
    return [];
  }

  const db = getAdminDb();
  const chunks = chunkArray(uniqueIds, 100);
  const results: T[] = [];

  for (const chunk of chunks) {
    const refs = chunk.map((id) => db.collection(collectionName).doc(id));
    const snapshots = await db.getAll(...refs);
    for (const snap of snapshots) {
      if (!snap.exists) continue;
      results.push(
        (options?.omitId
          ? snap.data()
          : { id: snap.id, ...snap.data() }) as T,
      );
    }
  }
  return results;
}

/**
 * Queries a Firestore collection using chunked `in` filters (max 30 per query)
 * on a single indexed field so only relevant scoped documents are read.
 */
export async function queryFieldIn<T>(
  collectionName: string,
  field: string,
  values: readonly string[],
): Promise<T[]> {
  const uniqueValues = Array.from(
    new Set(values.filter((v) => Boolean(v?.trim()))),
  );
  if (uniqueValues.length === 0) {
    return [];
  }

  const db = getAdminDb();
  const chunks = chunkArray(uniqueValues, 30);
  const snapshots = await Promise.all(
    chunks.map((chunk) =>
      db.collection(collectionName).where(field, "in", chunk).get(),
    ),
  );

  const results: T[] = [];
  for (const snap of snapshots) {
    for (const doc of snap.docs) {
      results.push({ id: doc.id, ...doc.data() } as T);
    }
  }
  return results;
}

/**
 * Uses Firestore server-side `.count()` aggregation (1 index read per 1,000 docs)
 * with graceful fallback when running against simple unit-test query mocks.
 */
export async function countFirestoreQuery(
  query: FirebaseFirestore.Query | FirebaseFirestore.CollectionReference,
): Promise<number> {
  const maybeAggregate = query as unknown as {
    count?: () => { get: () => Promise<{ data: () => { count: number } }> };
  };
  if (typeof maybeAggregate.count === "function") {
    const snap = await maybeAggregate.count().get();
    return snap.data().count;
  }
  const snap = await query.get();
  return snap.size;
}
