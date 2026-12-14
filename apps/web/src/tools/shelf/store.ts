/** Sets the person chose to keep, in this browser's own database. */
export interface KeptShot {
  id: string;
  image: Blob;
  width: number;
  height: number;
  caption: string;
}
export interface KeptSet {
  id: string;
  name: string;
  shots: KeptShot[];
}

export const SHELF_DATABASE = 'carrylet-shelf';
const STORE = 'kept';
const KEY = 'sets';

function open(): Promise<IDBDatabase> {
  return new Promise((done, failed) => {
    const request = indexedDB.open(SHELF_DATABASE, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => done(request.result);
    request.onerror = () => failed(request.error);
  });
}

async function inStore<T>(
  mode: IDBTransactionMode,
  work: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const database = await open();
  try {
    return await new Promise<T>((done, failed) => {
      const transaction = database.transaction(STORE, mode);
      const request = work(transaction.objectStore(STORE));
      transaction.oncomplete = () => done(request.result);
      transaction.onabort = () => failed(transaction.error);
    });
  } finally {
    // Left open, it would block "Clear everything".
    database.close();
  }
}

/** Stored as plain bytes: Safari can refuse to store a picture as it is. */
type Stored = Omit<KeptSet, 'shots'> & {
  shots: (Omit<KeptShot, 'image'> & { bytes: ArrayBuffer; type: string })[];
};

export async function keep(sets: KeptSet[]): Promise<void> {
  // Read before the database is opened: a transaction does not wait.
  const stored: Stored[] = await Promise.all(
    sets.map(async (set) => ({
      ...set,
      shots: await Promise.all(
        set.shots.map(async ({ image, ...shot }) => ({
          ...shot,
          bytes: await image.arrayBuffer(),
          type: image.type,
        })),
      ),
    })),
  );
  await inStore('readwrite', (store) => store.put(stored, KEY));
}

export const forget = () => inStore('readwrite', (store) => store.delete(KEY));

export async function kept(): Promise<KeptSet[]> {
  const found: unknown = await inStore('readonly', (store) => store.get(KEY));
  if (!Array.isArray(found)) return [];
  return (found as Stored[]).map((set) => ({
    ...set,
    shots: set.shots.map(({ bytes, type, ...shot }) => ({
      ...shot,
      image: new Blob([bytes], { type }),
    })),
  }));
}
