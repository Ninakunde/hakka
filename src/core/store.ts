// Where cases are saved. Nothing is sent to a server.
import { createStore, del, get, set, values } from 'idb-keyval';
import type { Case } from './case';

// What any storage must be able to do. The app uses idbStore; tests use memoryStore.
export interface CaseStore {
  list(): Promise<Case[]>;
  get(id: string): Promise<Case | undefined>;
  put(c: Case): Promise<void>;
  remove(id: string): Promise<void>;
  putPhoto(blob: Blob): Promise<string>;
  getPhoto(id: string): Promise<Blob | undefined>;
}

/** Cases and photos in IndexedDB, on this device only. */
export function idbStore(): CaseStore {
  const cases = createStore('hakka-cases', 'cases');
  const photos = createStore('hakka-photos', 'photos');
  return {
    list: () => values<Case>(cases),
    get: (id) => get<Case>(id, cases),
    put: (c) => set(c.id, c, cases),
    remove: (id) => del(id, cases),
    // Photos are kept apart from cases, which refer to them by id.
    async putPhoto(blob) {
      const id = crypto.randomUUID();
      await set(id, blob, photos);
      return id;
    },
    getPhoto: (id) => get<Blob>(id, photos),
  };
}

// Temporary storage for tests. Cases are copied in and out, as a real database would do.
export function memoryStore(initial: Case[] = []): CaseStore {
  const cases = new Map(initial.map((c) => [c.id, structuredClone(c)]));
  const photos = new Map<string, Blob>();
  return {
    list: async () => [...cases.values()].map((c) => structuredClone(c)),
    get: async (id) => (cases.has(id) ? structuredClone(cases.get(id)!) : undefined),
    put: async (c) => void cases.set(c.id, structuredClone(c)),
    remove: async (id) => void cases.delete(id),
    async putPhoto(blob) {
      const id = crypto.randomUUID();
      photos.set(id, blob);
      return id;
    },
    getPhoto: async (id) => photos.get(id),
  };
}
