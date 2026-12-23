// Science Alive fork (hello-wattson#1337): /saved-projects hands the projects saved in this browser to hellowattson.ca,
// so a club member can copy fall work into their account. Read-only: it never writes to or deletes from the store, and it
// sends nothing over the network. hello-wattson's src/js/fall-pixel.ts is the other end of the message.
import type { StorageItem } from './storage/models';

export interface HandoverProject {
  id: string;
  title: string;
  changed: number;
  language: string;
  code: string;
}

export const LIST_REQUEST = 'sa:list-saved-projects';
export const LIST_REPLY = 'sa:saved-projects';

/** Who may ask. The staging and dev origins are only in those builds (`SA_BUILD` in scripts/utils.js). */
export const isListAllowedOrigin = (origin: string, build = process.env.SA_BUILD): boolean => {
  if (build === 'staging') {
    return [
      'https://staging.hellowattson.ca',
      'https://hellowattson-staging.saadmin4.workers.dev',
    ].includes(origin);
  }
  if (build === 'dev') return /^http:\/\/localhost(:\d+)?$/.test(origin);
  return origin === 'https://hellowattson.ca';
};

/** The saved items as plain fields; an item that is not a project is left out. */
export const toProjects = (items: Array<Partial<StorageItem> | null | undefined>) =>
  items
    .flatMap((item): HandoverProject[] => {
      if (!item || typeof item.id !== 'string' || !item.config) return [];
      const { title, script } = item.config;
      return [
        {
          id: item.id,
          title: typeof title === 'string' ? title : '',
          changed: typeof item.lastModified === 'number' ? item.lastModified : 0,
          language: typeof script?.language === 'string' ? script.language : '',
          code: typeof script?.content === 'string' ? script.content : '',
        },
      ];
    })
    .sort((a, b) => b.changed - a.changed);

/** Every item in the store storage.ts writes with localforage. A browser that never had one is left without one. */
export const readSavedItems = (idb: IDBFactory): Promise<Array<Partial<StorageItem>>> =>
  new Promise((resolve, reject) => {
    const store = '__livecodes_data__';
    const open = idb.open('livecodes');
    let isNew = false;
    open.onupgradeneeded = () => {
      isNew = true;
      open.transaction?.abort(); // no database here: do not create one
    };
    open.onerror = () => (isNew ? resolve([]) : reject(open.error));
    open.onsuccess = () => {
      const db = open.result;
      if (!db.objectStoreNames.contains(store)) {
        db.close();
        resolve([]);
        return;
      }
      const all = db.transaction(store, 'readonly').objectStore(store).getAll();
      all.onsuccess = () => {
        db.close();
        resolve(all.result);
      };
      all.onerror = () => {
        db.close();
        reject(all.error);
      };
    };
  });

/** Answers a request from the page that embeds this one, and only to that page's origin. */
export const createResponder =
  (
    parent: unknown,
    read: () => Promise<HandoverProject[]>,
    allowed: (origin: string) => boolean = isListAllowedOrigin,
  ) =>
  async (event: Pick<MessageEvent, 'origin' | 'source' | 'data'>) => {
    if (event.source !== parent || !allowed(event.origin)) return;
    if (event.data?.type !== LIST_REQUEST) return;
    try {
      const projects = await read();
      (event.source as Window).postMessage({ type: LIST_REPLY, projects }, event.origin);
    } catch {
      // unreadable store: no answer, and the asking page shows nothing
    }
  };
